#import "RelayRefreshTasks.h"
#import "RelayRefreshRegistry.h"

#import <BackgroundTasks/BackgroundTasks.h>
#import <UIKit/UIKit.h>
#import <objc/message.h>
#import <os/log.h>

static NSString *const RelayRefreshMinutesKey = @"relay.refresh.minutes";
static NSString *const RelayRefreshStarted = @"refreshStarted";
static NSString *const RelayRefreshExpired = @"refreshExpired";

static os_log_t RelayRefreshLog(void) {
  static os_log_t log;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    log = os_log_create("sk.relay.mobile", "relay-refresh");
  });
  return log;
}

static NSString *_Nullable RelayRefreshIdentifier(void) {
  NSString *bundleIdentifier = [[NSBundle mainBundle] bundleIdentifier];
  if (bundleIdentifier.length == 0) {
    return nil;
  }
  return [bundleIdentifier stringByAppendingString:@".refresh"];
}

static BOOL RelayRefreshIsPermitted(NSString *identifier) {
  id permitted = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"BGTaskSchedulerPermittedIdentifiers"];
  return [permitted isKindOfClass:[NSArray class]] && [(NSArray *)permitted containsObject:identifier];
}

static NSString *RelayScheduleFailure(NSError *_Nullable error) {
  if (![error.domain isEqualToString:BGTaskSchedulerErrorDomain]) {
    return @"failed";
  }
  if (error.code == BGTaskSchedulerErrorCodeUnavailable) {
    return @"unavailable";
  }
  if (error.code == BGTaskSchedulerErrorCodeTooManyPendingTaskRequests) {
    return @"too_many";
  }
  if (error.code == BGTaskSchedulerErrorCodeNotPermitted) {
    return @"not_permitted";
  }
  return @"failed";
}

static NSString *RelaySubmitRefresh(double minutes) {
  NSString *identifier = RelayRefreshIdentifier();
  if (identifier == nil) {
    return @"failed";
  }
  BGAppRefreshTaskRequest *request = [[BGAppRefreshTaskRequest alloc] initWithIdentifier:identifier];
  request.earliestBeginDate = [NSDate dateWithTimeIntervalSinceNow:minutes * 60.0];
  NSError *error = nil;
  if ([[BGTaskScheduler sharedScheduler] submitTaskRequest:request error:&error]) {
    return @"scheduled";
  }
  return RelayScheduleFailure(error);
}

@implementation RelayRefreshTasks

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

- (NSArray<NSString *> *)supportedEvents {
  return @[ RelayRefreshStarted, RelayRefreshExpired ];
}

- (void)startObserving {
  [RelayRefreshRegistry shared].emitter = self;
  [RelayRefreshTasks deliverPending];
}

- (void)stopObserving {
  RelayRefreshRegistry *registry = [RelayRefreshRegistry shared];
  if (registry.emitter == self) {
    registry.emitter = nil;
  }
}

+ (void)deliverPending {
  RelayRefreshRegistry *registry = [RelayRefreshRegistry shared];
  RelayRefreshTasks *emitter = registry.emitter;
  if (emitter == nil) {
    return;
  }
  NSDictionary<NSString *, id> *started = [registry claimPending];
  if (started == nil) {
    return;
  }
  [emitter sendEventWithName:RelayRefreshStarted body:started];
}

+ (void)registerLaunchHandler {
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    NSString *identifier = RelayRefreshIdentifier();
    if (identifier == nil || !RelayRefreshIsPermitted(identifier)) {
      os_log_error(RelayRefreshLog(), "relay-refresh is not permitted by Info.plist");
      return;
    }
    BOOL registered = [[BGTaskScheduler sharedScheduler] registerForTaskWithIdentifier:identifier
                                                                            usingQueue:nil
                                                                         launchHandler:^(BGTask *task) {
                                                                           [RelayRefreshTasks launch:task];
                                                                         }];
    if (!registered) {
      os_log_error(RelayRefreshLog(), "relay-refresh could not register its launch handler");
    }
  });
}

+ (void)scheduleNext {
  double minutes = [[NSUserDefaults standardUserDefaults] doubleForKey:RelayRefreshMinutesKey];
  if (!(minutes > 0)) {
    return;
  }
  NSString *result = RelaySubmitRefresh(minutes);
  os_log(RelayRefreshLog(), "relay-refresh next request: %{public}@", result);
}

+ (void)launch:(BGTask *)task {
  [self scheduleNext];
  NSString *taskId = [[NSUUID UUID] UUIDString];
  RelayRefreshRegistry *registry = [RelayRefreshRegistry shared];
  [registry admit:[[RelayRefreshTaskEntry alloc] initWithTask:task] withId:taskId];
  task.expirationHandler = ^{
    [RelayRefreshTasks expire:taskId];
  };
  [self deliverPending];
}

+ (void)complete:(BGTask *)task success:(BOOL)success {
  [task setTaskCompletedWithSuccess:success];
  os_log(RelayRefreshLog(), "relay-refresh completed: %{public}s", success ? "success" : "failed");
}

+ (void)expire:(NSString *)taskId {
  RelayRefreshRegistry *registry = [RelayRefreshRegistry shared];
  BGTask *task = [[registry forget:taskId] claim];
  if (task == nil) {
    return;
  }
  [registry.emitter sendEventWithName:RelayRefreshExpired body:@{@"id" : taskId}];
  [self complete:task success:NO];
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(takePendingRefresh) {
  NSDictionary<NSString *, id> *started = [[RelayRefreshRegistry shared] claimPending];
  return started == nil ? (id)[NSNull null] : started;
}

RCT_EXPORT_METHOD(finishRefresh : (NSString *)taskId success : (BOOL)success resolve : (
    RCTPromiseResolveBlock)resolve reject : (RCTPromiseRejectBlock)reject) {
  BGTask *task = [[[RelayRefreshRegistry shared] forget:taskId] claim];
  if (task == nil) {
    resolve(@NO);
    return;
  }
  [RelayRefreshTasks complete:task success:success];
  resolve(@YES);
}

RCT_EXPORT_METHOD(scheduleRefresh : (double)minutes resolve : (RCTPromiseResolveBlock)resolve reject : (
    RCTPromiseRejectBlock)reject) {
  if (!(minutes > 0) || !isfinite(minutes)) {
    resolve(@"failed");
    return;
  }
  NSString *result = RelaySubmitRefresh(minutes);
  if ([result isEqualToString:@"scheduled"]) {
    [[NSUserDefaults standardUserDefaults] setDouble:minutes forKey:RelayRefreshMinutesKey];
  }
  resolve(result);
}

#if DEBUG
RCT_EXPORT_METHOD(simulateRefreshForTesting : (double)delayMs resolve : (RCTPromiseResolveBlock)resolve reject : (
    RCTPromiseRejectBlock)reject) {
  NSString *identifier = RelayRefreshIdentifier();
  SEL simulate = NSSelectorFromString(@"_simulateLaunchForTaskWithIdentifier:");
  BGTaskScheduler *scheduler = [BGTaskScheduler sharedScheduler];
  if (identifier == nil || ![scheduler respondsToSelector:simulate]) {
    resolve(nil);
    return;
  }
  int64_t delay = (int64_t)(MAX(delayMs, 0) * NSEC_PER_MSEC);
  dispatch_async(dispatch_get_main_queue(), ^{
    UIApplication *application = [UIApplication sharedApplication];
    __block UIBackgroundTaskIdentifier keepAlive = UIBackgroundTaskInvalid;
    void (^endKeepAlive)(void) = ^{
      if (keepAlive == UIBackgroundTaskInvalid) {
        return;
      }
      [application endBackgroundTask:keepAlive];
      keepAlive = UIBackgroundTaskInvalid;
    };
    dispatch_block_t fire = dispatch_block_create((dispatch_block_flags_t)0, ^{
      ((void (*)(id, SEL, NSString *))objc_msgSend)(scheduler, simulate, identifier);
      endKeepAlive();
    });
    keepAlive = [application beginBackgroundTaskWithName:@"relay-refresh-simulate"
                                       expirationHandler:^{
                                         dispatch_block_cancel(fire);
                                         os_log(RelayRefreshLog(), "relay-refresh simulate cancelled: no background time left");
                                         endKeepAlive();
                                       }];
    if (keepAlive == UIBackgroundTaskInvalid) {
      os_log_error(RelayRefreshLog(), "relay-refresh simulate not armed: no background time");
      return;
    }
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, delay), dispatch_get_main_queue(), fire);
  });
  resolve(nil);
}
#endif

@end
