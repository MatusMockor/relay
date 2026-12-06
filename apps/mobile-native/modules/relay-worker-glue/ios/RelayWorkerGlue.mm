#import <React/RCTBridgeModule.h>
#import <ReactCommon/CallInvoker.h>
#import <Security/SecRandom.h>
#import <jsi/jsi.h>
#import <os/log.h>
#import <worklets/WorkletRuntime/WorkletRuntime.h>

#import "RelayFileGlue.h"
#import "RelayGlueSupport.h"
#import "WorkerCallInvoker.h"

#include <atomic>
#include <exception>
#include <memory>
#include <optional>
#include <string>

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

using relay::isByteCount;
using relay::stringArgument;
using relay::writeLog;
using relay::attachmentCachePath;
using relay::installFileGlue;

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
