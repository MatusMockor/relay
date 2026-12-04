#pragma once

#include <ReactCommon/CallInvoker.h>
#include <jsi/jsi.h>
#include <worklets/WorkletRuntime/WorkletRuntime.h>

#include <memory>
#include <stdexcept>
#include <utility>

namespace relay {

class WorkerCallInvoker : public facebook::react::CallInvoker {
 public:
  explicit WorkerCallInvoker(std::weak_ptr<worklets::WorkletRuntime> runtime) : runtime_(std::move(runtime)) {}

  void invokeAsync(facebook::react::CallFunc &&func) noexcept override {
    auto runtime = runtime_.lock();
    if (!runtime) {
      return;
    }
    runtime->schedule([func = std::move(func)](facebook::jsi::Runtime &rt) { func(rt); });
  }

  void invokeSync(facebook::react::CallFunc &&) override {
    throw std::logic_error("WorkerCallInvoker only schedules onto the worker thread; invokeSync is not supported");
  }

 private:
  std::weak_ptr<worklets::WorkletRuntime> runtime_;
};

}
