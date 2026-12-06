#import <Foundation/Foundation.h>

#import "RelayFileGlue.h"
#import "RelayGlueSupport.h"

#include <cerrno>
#include <cstdio>
#include <cstring>
#include <fcntl.h>
#include <functional>
#include <sys/stat.h>
#include <unistd.h>

namespace jsi = facebook::jsi;

namespace {

using relay::isByteCount;
using relay::stringArgument;
using relay::writeLog;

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

bool refused(const char *operation, const std::string &relative) {
  writeLog("error", std::string(operation) + " refused the path " + relative);
  return false;
}

bool failed(const char *operation, const std::string &relative, int error) {
  writeLog("error", std::string(operation) + " failed for " + relative + ": " + std::strerror(error));
  return false;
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
  if (!path) {
    return refused("__relayFileCreate", relative);
  }
  if (!createParents(root, relative)) {
    return failed("__relayFileCreate", relative, errno);
  }
  int descriptor = open(path->c_str(), O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
  if (descriptor < 0 || close(descriptor) != 0) {
    return failed("__relayFileCreate", relative, errno);
  }
  return true;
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
    return refused("__relayFileAppend", relative);
  }
  int descriptor = open(path->c_str(), O_WRONLY | O_APPEND | O_NOFOLLOW | O_CLOEXEC);
  if (descriptor < 0) {
    return failed("__relayFileAppend", relative, errno);
  }
  bool written = writeAll(descriptor, bytes, length);
  int writeError = errno;
  bool closed = close(descriptor) == 0;
  if (!written) {
    return failed("__relayFileAppend", relative, writeError);
  }
  if (!closed) {
    return failed("__relayFileAppend", relative, errno);
  }
  return true;
}

bool moveFile(const std::string &root, const std::string &from, const std::string &to) {
  auto source = insideRoot(root, from);
  auto target = insideRoot(root, to);
  if (!source || !target) {
    return refused("__relayFileMove", from + " to " + to);
  }
  if (renamex_np(source->c_str(), target->c_str(), RENAME_EXCL) != 0) {
    return failed("__relayFileMove", from + " to " + to, errno);
  }
  return true;
}

bool removeEntry(const std::string &root, const std::string &relative) {
  auto path = insideRoot(root, relative);
  NSString *entry = path ? [NSString stringWithUTF8String:path->c_str()] : nil;
  if (entry == nil) {
    return refused("__relayFileRemove", relative);
  }
  NSError *error = nil;
  if ([[NSFileManager defaultManager] removeItemAtPath:entry error:&error]) {
    return true;
  }
  NSString *domain = error.domain ?: @"unknown";
  writeLog("error", "__relayFileRemove failed for " + relative + ": " + std::string(domain.UTF8String ?: "unknown") +
                        " " + std::to_string(static_cast<long>(error.code)));
  return false;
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

}

namespace relay {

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

}
