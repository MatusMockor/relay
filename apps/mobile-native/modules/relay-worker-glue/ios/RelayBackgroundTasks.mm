#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <UIKit/UIKit.h>
#import <os/lock.h>

static NSNumber *const RelayBackgroundTaskRefused = @(-1);
static NSNumber *const RelayBackgroundTaskExpiredWhileBeginning = @(-2);

typedef NS_ENUM(NSInteger, RelayBackgroundTaskState) {
  RelayBackgroundTaskRegistering,
  RelayBackgroundTaskExpiredWhileRegistering,
  RelayBackgroundTaskLive,
  RelayBackgroundTaskClaimed,
};

@interface RelayBackgroundTaskEntry : NSObject
- (BOOL)finishRegistration:(UIBackgroundTaskIdentifier)task;
- (UIBackgroundTaskIdentifier)claimForExpiry;
- (BOOL)claimForEnd;
@end

@implementation RelayBackgroundTaskEntry {
  UIBackgroundTaskIdentifier _task;
  RelayBackgroundTaskState _state;
  os_unfair_lock _lock;
}

- (instancetype)init {
  if (self = [super init]) {
    _task = UIBackgroundTaskInvalid;
    _state = RelayBackgroundTaskRegistering;
    _lock = OS_UNFAIR_LOCK_INIT;
  }
  return self;
}

- (BOOL)finishRegistration:(UIBackgroundTaskIdentifier)task {
  os_unfair_lock_lock(&_lock);
  BOOL live = _state == RelayBackgroundTaskRegistering;
  _task = task;
  _state = live ? RelayBackgroundTaskLive : RelayBackgroundTaskClaimed;
  os_unfair_lock_unlock(&_lock);
  return live;
}

- (UIBackgroundTaskIdentifier)claimForExpiry {
  os_unfair_lock_lock(&_lock);
  UIBackgroundTaskIdentifier claimed = UIBackgroundTaskInvalid;
  if (_state == RelayBackgroundTaskLive) {
    claimed = _task;
    _state = RelayBackgroundTaskClaimed;
  }
  if (_state == RelayBackgroundTaskRegistering) {
    _state = RelayBackgroundTaskExpiredWhileRegistering;
  }
  os_unfair_lock_unlock(&_lock);
  return claimed;
}

- (BOOL)claimForEnd {
  os_unfair_lock_lock(&_lock);
  BOOL claimed = _state == RelayBackgroundTaskLive;
  if (claimed) {
    _state = RelayBackgroundTaskClaimed;
  }
  os_unfair_lock_unlock(&_lock);
  return claimed;
}

@end

@interface RelayBackgroundTasks : RCTEventEmitter <RCTBridgeModule>
@end

@implementation RelayBackgroundTasks {
  NSMutableDictionary<NSNumber *, RelayBackgroundTaskEntry *> *_tasks;
  os_unfair_lock _lock;
}

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

- (instancetype)init {
  if (self = [super init]) {
    _tasks = [NSMutableDictionary new];
    _lock = OS_UNFAIR_LOCK_INIT;
  }
  return self;
}

- (NSArray<NSString *> *)supportedEvents {
  return @[ @"expired" ];
}

- (void)rememberTask:(UIBackgroundTaskIdentifier)task entry:(RelayBackgroundTaskEntry *)entry {
  os_unfair_lock_lock(&_lock);
  _tasks[@(task)] = entry;
  os_unfair_lock_unlock(&_lock);
}

- (RelayBackgroundTaskEntry *)forgetTask:(UIBackgroundTaskIdentifier)task {
  NSNumber *key = @(task);
  os_unfair_lock_lock(&_lock);
  RelayBackgroundTaskEntry *entry = _tasks[key];
  [_tasks removeObjectForKey:key];
  os_unfair_lock_unlock(&_lock);
  return entry;
}

- (void)expireTask:(UIBackgroundTaskIdentifier)task {
  [self forgetTask:task];
  [self sendEventWithName:@"expired" body:@{@"id" : @(task)}];
}

+ (void)expireEntry:(RelayBackgroundTaskEntry *)entry owner:(RelayBackgroundTasks *)owner {
  UIBackgroundTaskIdentifier claimed = [entry claimForExpiry];
  if (claimed == UIBackgroundTaskInvalid) {
    return;
  }
  [owner expireTask:claimed];
  [[UIApplication sharedApplication] endBackgroundTask:claimed];
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(beginBackgroundTask : (NSString *)name) {
  __weak RelayBackgroundTasks *weakSelf = self;
  RelayBackgroundTaskEntry *entry = [RelayBackgroundTaskEntry new];
  UIApplication *application = [UIApplication sharedApplication];
  UIBackgroundTaskIdentifier task =
      [application beginBackgroundTaskWithName:name
                             expirationHandler:^{
                               [RelayBackgroundTasks expireEntry:entry owner:weakSelf];
                             }];
  if (task == UIBackgroundTaskInvalid) {
    return RelayBackgroundTaskRefused;
  }
  [self rememberTask:task entry:entry];
  if (![entry finishRegistration:task]) {
    [self forgetTask:task];
    [application endBackgroundTask:task];
    return RelayBackgroundTaskExpiredWhileBeginning;
  }
  return @(task);
}

RCT_EXPORT_METHOD(endBackgroundTask : (double)taskId) {
  UIBackgroundTaskIdentifier task = (UIBackgroundTaskIdentifier)taskId;
  RelayBackgroundTaskEntry *entry = [self forgetTask:task];
  if (entry == nil || ![entry claimForEnd]) {
    return;
  }
  [[UIApplication sharedApplication] endBackgroundTask:task];
}

@end
