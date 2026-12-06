#pragma once

#include <jsi/jsi.h>

#include <optional>
#include <string>

namespace relay {

std::optional<std::string> attachmentCachePath();

void installFileGlue(facebook::jsi::Runtime &rt, const std::string &root);

}
