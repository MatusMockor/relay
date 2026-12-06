#pragma once

#include <jsi/jsi.h>
#include <os/log.h>

#include <sys/stat.h>

#include <cerrno>
#include <cmath>
#include <string>

namespace relay {

constexpr double kMaxSafeInteger = 9007199254740991;

inline os_log_t relayLog() {
  static os_log_t log = os_log_create("sk.relay.mobile", "relay-core");
  return log;
}

inline os_log_type_t logTypeOf(const std::string &level) {
  if (level == "error") {
    return OS_LOG_TYPE_ERROR;
  }
  if (level == "debug") {
    return OS_LOG_TYPE_DEBUG;
  }
  return OS_LOG_TYPE_DEFAULT;
}

inline void writeLog(const std::string &level, const std::string &line) {
  os_log_with_type(relayLog(), logTypeOf(level), "[%{public}s] %{public}s", level.c_str(), line.c_str());
}

inline bool isSymlink(const std::string &path) {
  struct stat info;
  return lstat(path.c_str(), &info) == 0 && S_ISLNK(info.st_mode);
}

inline bool isRealDirectory(const std::string &path) {
  struct stat info;
  return lstat(path.c_str(), &info) == 0 && S_ISDIR(info.st_mode);
}

inline bool ensureDirectory(const std::string &path) {
  if (mkdir(path.c_str(), 0700) == 0) {
    return true;
  }
  if (errno != EEXIST) {
    return false;
  }
  if (isRealDirectory(path)) {
    return true;
  }
  writeLog("error", "The attachment cache refused " + path + " because it is not a real directory");
  errno = ENOTDIR;
  return false;
}

inline std::string stringArgument(facebook::jsi::Runtime &rt, const facebook::jsi::Value *args, size_t count, size_t index) {
  if (index >= count || !args[index].isString()) {
    return "";
  }
  return args[index].getString(rt).utf8(rt);
}

inline bool isByteCount(const facebook::jsi::Value &value) {
  if (!value.isNumber()) {
    return false;
  }
  double number = value.getNumber();
  return number >= 0 && number <= kMaxSafeInteger && std::floor(number) == number;
}

}
