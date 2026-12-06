#import <React/RCTBridgeModule.h>
#import <ReactCommon/CallInvoker.h>
#import <Security/SecRandom.h>
#import <jsi/jsi.h>
#import <os/log.h>
#import <worklets/WorkletRuntime/WorkletRuntime.h>

#import "WorkerCallInvoker.h"

#include <atomic>
#include <cerrno>
#include <cmath>
#include <cstdio>
#include <exception>
#include <fcntl.h>
#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <sys/stat.h>
#include <unistd.h>

namespace jsi = facebook::jsi;
namespace react = facebook::react;

namespace opsqlite {
std::shared_ptr<std::atomic<bool>> install(jsi::Runtime &rt, const std::shared_ptr<react::CallInvoker> &invoker,
                                           const char *base_path, const char *sqlite_vec_path);
}

@protocol RelayWorkerGlueRuntimeProvider <NSObject>
- (void *)runtime;
@end

namespace {

constexpr double kMaxRandomBytes = 65536;
constexpr double kMaxSafeInteger = 9007199254740991;

os_log_t relayLog() {
  static os_log_t log = os_log_create("sk.relay.mobile", "relay-core");
  return log;
}

os_log_type_t logTypeOf(const std::string &level) {
  if (level == "error") {
    return OS_LOG_TYPE_ERROR;
  }
  if (level == "debug") {
    return OS_LOG_TYPE_DEBUG;
  }
  return OS_LOG_TYPE_DEFAULT;
}

void writeLog(const std::string &level, const std::string &line) {
  os_log_with_type(relayLog(), logTypeOf(level), "[%{public}s] %{public}s", level.c_str(), line.c_str());
}

std::string stringArgument(jsi::Runtime &rt, const jsi::Value *args, size_t count, size_t index) {
  if (index >= count || !args[index].isString()) {
    return "";
  }
  return args[index].getString(rt).utf8(rt);
}

bool isByteCount(const jsi::Value &value) {
  if (!value.isNumber()) {
    return false;
  }
  double number = value.getNumber();
  return number >= 0 && number <= kMaxSafeInteger && std::floor(number) == number;
}

jsi::Function createNativeLog(jsi::Runtime &rt) {
  return jsi::Function::createFromHostFunction(
      rt, jsi::PropNameID::forAscii(rt, "__relayNativeLog"), 2,
      [](jsi::Runtime &runtime, const jsi::Value &, const jsi::Value *args, size_t count) -> jsi::Value {
        try {
          writeLog(stringArgument(runtime, args, count, 0), stringArgument(runtime, args, count, 1));
        } catch (...) {
          writeLog("error", "__relayNativeLog received an unreadable line");
        }
        return jsi::Value::undefined();
      });
}

void fillRandom(jsi::Runtime &runtime, const jsi::Value *args, size_t count) {
  if (count < 3 || !args[0].isObject() || !isByteCount(args[1]) || !isByteCount(args[2])) {
    throw jsi::JSError(runtime, "__relayGetRandomValues expects (ArrayBuffer, byteOffset, byteLength)");
  }
  jsi::Object target = args[0].getObject(runtime);
  if (!target.isArrayBuffer(runtime)) {
    throw jsi::JSError(runtime, "__relayGetRandomValues expects an ArrayBuffer");
  }
  jsi::ArrayBuffer buffer = target.getArrayBuffer(runtime);
  double size = static_cast<double>(buffer.size(runtime));
  double offset = args[1].getNumber();
  double length = args[2].getNumber();
  if (length > kMaxRandomBytes || offset > size || length > size - offset) {
    throw jsi::JSError(runtime, "__relayGetRandomValues range is outside the buffer");
  }
  if (length == 0) {
    return;
  }
  uint8_t *start = buffer.data(runtime) + static_cast<size_t>(offset);
  if (SecRandomCopyBytes(kSecRandomDefault, static_cast<size_t>(length), start) != errSecSuccess) {
    throw jsi::JSError(runtime, "SecRandomCopyBytes failed");
  }
}

jsi::Function createRandomValues(jsi::Runtime &rt) {
  return jsi::Function::createFromHostFunction(
      rt, jsi::PropNameID::forAscii(rt, "__relayGetRandomValues"), 3,
      [](jsi::Runtime &runtime, const jsi::Value &, const jsi::Value *args, size_t count) -> jsi::Value {
        fillRandom(runtime, args, count);
        return jsi::Value::undefined();
      });
}

bool ensureDirectory(const std::string &path) {
  return mkdir(path.c_str(), 0700) == 0 || errno == EEXIST;
}

bool isPlainSegment(const std::string &segment) {
  return !segment.empty() && segment != "." && segment != "..";
}

bool isSymlink(const std::string &path) {
  struct stat info;
  return lstat(path.c_str(), &info) == 0 && S_ISLNK(info.st_mode);
}

std::optional<std::string> insideRoot(const std::string &root, const std::string &relative) {
  if (relative.empty() || relative.front() == '/' || relative.find('\0') != std::string::npos) {
    return std::nullopt;
  }
  std::string current = root;
  size_t start = 0;
  while (start <= relative.size()) {
    size_t end = relative.find('/', start);
    if (end == std::string::npos) {
      end = relative.size();
    }
    std::string segment = relative.substr(start, end - start);
    if (!isPlainSegment(segment)) {
      return std::nullopt;
    }
    current += "/" + segment;
    if (isSymlink(current)) {
      return std::nullopt;
    }
    start = end + 1;
  }
  return current;
}

bool createParents(const std::string &root, const std::string &relative) {
  if (!ensureDirectory(root)) {
    return false;
  }
  size_t slash = relative.find('/');
  while (slash != std::string::npos) {
    if (!ensureDirectory(root + "/" + relative.substr(0, slash))) {
      return false;
    }
    slash = relative.find('/', slash + 1);
  }
  return true;
}

bool createFile(const std::string &root, const std::string &relative) {
  auto path = insideRoot(root, relative);
  if (!path || !createParents(root, relative)) {
    return false;
  }
  int descriptor = open(path->c_str(), O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
  if (descriptor < 0) {
    return false;
  }
  return close(descriptor) == 0;
}

bool writeAll(int descriptor, const uint8_t *bytes, size_t length) {
  size_t written = 0;
  while (written < length) {
    ssize_t count = write(descriptor, bytes + written, length - written);
    if (count < 0 && errno == EINTR) {
      continue;
    }
    if (count <= 0) {
      return false;
    }
    written += static_cast<size_t>(count);
  }
  return true;
}

bool appendFile(const std::string &root, const std::string &relative, const uint8_t *bytes, size_t length) {
  auto path = insideRoot(root, relative);
  if (!path) {
    return false;
  }
  int descriptor = open(path->c_str(), O_WRONLY | O_APPEND | O_NOFOLLOW | O_CLOEXEC);
  if (descriptor < 0) {
    return false;
  }
  bool written = writeAll(descriptor, bytes, length);
  return close(descriptor) == 0 && written;
}

bool moveFile(const std::string &root, const std::string &from, const std::string &to) {
  auto source = insideRoot(root, from);
  auto target = insideRoot(root, to);
  if (!source || !target) {
    return false;
  }
  return renamex_np(source->c_str(), target->c_str(), RENAME_EXCL) == 0;
}

bool removeEntry(const std::string &root, const std::string &relative) {
  auto path = insideRoot(root, relative);
  if (!path) {
    return false;
  }
  NSString *entry = [NSString stringWithUTF8String:path->c_str()];
  if (entry == nil) {
    return false;
  }
  return [[NSFileManager defaultManager] removeItemAtPath:entry error:nil];
}

std::string listFolders(const std::string &root) {
  NSString *directory = [NSString stringWithUTF8String:root.c_str()];
  if (directory == nil) {
    return "[]";
  }
  NSFileManager *manager = [NSFileManager defaultManager];
  NSArray<NSString *> *names = [manager contentsOfDirectoryAtPath:directory error:nil];
  NSMutableArray *folders = [NSMutableArray array];
  for (NSString *name in names ?: @[]) {
    NSDictionary *attributes = [manager attributesOfItemAtPath:[directory stringByAppendingPathComponent:name]
                                                         error:nil];
    NSDate *modified = attributes[NSFileModificationDate];
    if (![attributes[NSFileType] isEqualToString:NSFileTypeDirectory] || modified == nil) {
      continue;
    }
    [folders addObject:@{@"name" : name, @"modifiedAt" : @(modified.timeIntervalSince1970 * 1000.0)}];
  }
  NSData *json = [NSJSONSerialization dataWithJSONObject:folders options:0 error:nil];
  if (json == nil) {
    return "[]";
  }
  return std::string(static_cast<const char *>(json.bytes), json.length);
}

bool appendFromArguments(jsi::Runtime &runtime, const std::string &root, const jsi::Value *args, size_t count) {
  if (count < 4 || !args[0].isString() || !args[1].isObject() || !isByteCount(args[2]) || !isByteCount(args[3])) {
    return false;
  }
  jsi::Object target = args[1].getObject(runtime);
  if (!target.isArrayBuffer(runtime)) {
    return false;
  }
  jsi::ArrayBuffer buffer = target.getArrayBuffer(runtime);
  double size = static_cast<double>(buffer.size(runtime));
  double offset = args[2].getNumber();
  double length = args[3].getNumber();
  if (offset > size || length > size - offset) {
    return false;
  }
  const uint8_t *start = length == 0 ? nullptr : buffer.data(runtime) + static_cast<size_t>(offset);
  return appendFile(root, stringArgument(runtime, args, count, 0), start, static_cast<size_t>(length));
}

using FileOperation = std::function<bool(jsi::Runtime &, const jsi::Value *, size_t)>;

jsi::Function createFileFunction(jsi::Runtime &rt, const char *name, unsigned int length, FileOperation operation) {
  return jsi::Function::createFromHostFunction(
      rt, jsi::PropNameID::forAscii(rt, name), length,
      [operation](jsi::Runtime &runtime, const jsi::Value &, const jsi::Value *args, size_t count) -> jsi::Value {
        try {
          return jsi::Value(operation(runtime, args, count));
        } catch (...) {
          return jsi::Value(false);
        }
      });
}

using TextOperation = std::function<std::string()>;

jsi::Function createTextFunction(jsi::Runtime &rt, const char *name, TextOperation operation) {
  return jsi::Function::createFromHostFunction(
      rt, jsi::PropNameID::forAscii(rt, name), 0,
      [operation, name](jsi::Runtime &runtime, const jsi::Value &, const jsi::Value *, size_t) -> jsi::Value {
        try {
          return jsi::String::createFromUtf8(runtime, operation());
        } catch (...) {
          writeLog("error", std::string(name) + " failed");
          return jsi::String::createFromUtf8(runtime, "");
        }
      });
}

void installFileGlue(jsi::Runtime &rt, const std::string &root) {
  jsi::Object global = rt.global();
  global.setProperty(rt, "__relayAttachmentDirectory", createTextFunction(rt, "__relayAttachmentDirectory", [root]() {
                       return ensureDirectory(root) ? root : std::string();
                     }));
  global.setProperty(rt, "__relayFileCreate",
                     createFileFunction(rt, "__relayFileCreate", 1,
                                        [root](jsi::Runtime &runtime, const jsi::Value *args, size_t count) {
                                          return count >= 1 && args[0].isString() &&
                                                 createFile(root, stringArgument(runtime, args, count, 0));
                                        }));
  global.setProperty(rt, "__relayFileAppend",
                     createFileFunction(rt, "__relayFileAppend", 4,
                                        [root](jsi::Runtime &runtime, const jsi::Value *args, size_t count) {
                                          return appendFromArguments(runtime, root, args, count);
                                        }));
  global.setProperty(rt, "__relayFileMove",
                     createFileFunction(rt, "__relayFileMove", 2,
                                        [root](jsi::Runtime &runtime, const jsi::Value *args, size_t count) {
                                          return count >= 2 && args[0].isString() && args[1].isString() &&
                                                 moveFile(root, stringArgument(runtime, args, count, 0),
                                                          stringArgument(runtime, args, count, 1));
                                        }));
  global.setProperty(rt, "__relayFileRemove",
                     createFileFunction(rt, "__relayFileRemove", 1,
                                        [root](jsi::Runtime &runtime, const jsi::Value *args, size_t count) {
                                          return count >= 1 && args[0].isString() &&
                                                 removeEntry(root, stringArgument(runtime, args, count, 0));
                                        }));
  global.setProperty(rt, "__relayFileList",
                     createTextFunction(rt, "__relayFileList", [root]() { return listFolders(root); }));
}

void installOnWorker(jsi::Runtime &workerRt, const std::shared_ptr<react::CallInvoker> &invoker,
                     const std::string &basePath, const std::optional<std::string> &attachmentsPath) {
  try {
    workerRt.global().setProperty(workerRt, "__relayNativeLog", createNativeLog(workerRt));
    workerRt.global().setProperty(workerRt, "__relayGetRandomValues", createRandomValues(workerRt));
    opsqlite::install(workerRt, invoker, basePath.c_str(), "");
    if (attachmentsPath) {
      installFileGlue(workerRt, *attachmentsPath);
    }
  } catch (const std::exception &error) {
    writeLog("error", std::string("Failed to install native services on the worker: ") + error.what());
  } catch (...) {
    writeLog("error", "Failed to install native services on the worker");
  }
}

std::shared_ptr<worklets::WorkletRuntime> workletRuntimeOf(jsi::Runtime &rt, const jsi::Value *args, size_t count) {
  if (count < 1 || !args[0].isObject()) {
    throw jsi::JSError(rt, "__relayInstallOnWorker expects the runtime returned by createWorkletRuntime");
  }
  jsi::Object holder = args[0].getObject(rt);
  if (!holder.isHostObject<worklets::WorkletRuntime>(rt)) {
    throw jsi::JSError(rt, "__relayInstallOnWorker expects the runtime returned by createWorkletRuntime");
  }
  auto worker = holder.getHostObject<worklets::WorkletRuntime>(rt);
  if (!worker) {
    throw jsi::JSError(rt, "__relayInstallOnWorker received an empty worklet runtime");
  }
  return worker;
}

jsi::Function createWorkerInstaller(jsi::Runtime &rt, const std::string &basePath,
                                    const std::optional<std::string> &attachmentsPath) {
  return jsi::Function::createFromHostFunction(
      rt, jsi::PropNameID::forAscii(rt, "__relayInstallOnWorker"), 1,
      [basePath, attachmentsPath](jsi::Runtime &runtime, const jsi::Value &, const jsi::Value *args,
                                  size_t count) -> jsi::Value {
        auto worker = workletRuntimeOf(runtime, args, count);
        auto invoker = std::make_shared<relay::WorkerCallInvoker>(worker);
        worker->schedule([invoker, basePath, attachmentsPath](jsi::Runtime &workerRt) {
          installOnWorker(workerRt, invoker, basePath, attachmentsPath);
        });
        return jsi::Value::undefined();
      });
}

std::optional<std::string> libraryPath() {
  NSArray<NSString *> *paths = NSSearchPathForDirectoriesInDomains(NSLibraryDirectory, NSUserDomainMask, YES);
  NSString *path = paths.firstObject;
  if (path == nil) {
    return std::nullopt;
  }
  const char *utf8 = [path UTF8String];
  if (utf8 == nullptr) {
    return std::nullopt;
  }
  return std::string(utf8);
}

std::optional<std::string> attachmentCachePath() {
  NSArray<NSString *> *paths = NSSearchPathForDirectoriesInDomains(NSCachesDirectory, NSUserDomainMask, YES);
  NSString *caches = paths.firstObject;
  if (caches == nil) {
    return std::nullopt;
  }
  const char *utf8 = [[caches stringByAppendingPathComponent:@"attachments"] UTF8String];
  if (utf8 == nullptr) {
    return std::nullopt;
  }
  std::string path(utf8);
  if (!ensureDirectory(path)) {
    return std::nullopt;
  }
  return path;
}

}

@interface RelayWorkerGlue : NSObject <RCTBridgeModule>
@end

@implementation RelayWorkerGlue

@synthesize bridge = _bridge;

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(bundleIdentifier) {
  NSString *identifier = [[NSBundle mainBundle] bundleIdentifier];
  return identifier == nil ? @"" : identifier;
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(install) {
  jsi::Runtime *runtime = nullptr;
  @try {
    runtime = static_cast<jsi::Runtime *>([(id<RelayWorkerGlueRuntimeProvider>)_bridge runtime]);
  } @catch (NSException *exception) {
    writeLog("error", "RelayWorkerGlue could not reach the React Native runtime");
    return @false;
  }
  if (runtime == nullptr) {
    return @false;
  }
  auto databaseBasePath = libraryPath();
  if (!databaseBasePath) {
    writeLog("error", "RelayWorkerGlue could not find the Library directory");
    return @false;
  }
  auto attachments = attachmentCachePath();
  if (!attachments) {
    writeLog("error", "RelayWorkerGlue could not create the attachment cache directory");
  }
  jsi::Runtime &rt = *runtime;
  rt.global().setProperty(rt, "__relayNativeLog", createNativeLog(rt));
  rt.global().setProperty(rt, "__relayGetRandomValues", createRandomValues(rt));
  if (attachments) {
    installFileGlue(rt, *attachments);
  }
  rt.global().setProperty(rt, "__relayInstallOnWorker", createWorkerInstaller(rt, *databaseBasePath, attachments));
  return @true;
}

@end
