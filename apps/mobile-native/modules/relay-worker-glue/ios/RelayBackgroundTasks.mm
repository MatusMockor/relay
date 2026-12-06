#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <UIKit/UIKit.h>
#import <os/lock.h>

@interface RelayBackgroundTaskSlot : NSObject
- (BOOL)assign:(UIBackgroundTaskIdentifier)task;
- (UIBackgroundTaskIdentifier)expire;
@end

@implementation RelayBackgroundTaskSlot {
  UIBackgroundTaskIdentifier _task;
  BOOL _expired;
  os_unfair_lock _lock;
}

- (instancetype)init {
  if (self = [super init]) {
    _task = UIBackgroundTaskInvalid;
    _expired = NO;
    _lock = OS_UNFAIR_LOCK_INIT;
  }
  return self;
}

- (BOOL)assign:(UIBackgroundTaskIdentifier)task {
  os_unfair_lock_lock(&_lock);
  BOOL expired = _expired;
  if (!expired) {
    _task = task;
  }
  os_unfair_lock_unlock(&_lock);
  return !expired;
}

- (UIBackgroundTaskIdentifier)expire {
  os_unfair_lock_lock(&_lock);
  _expired = YES;
  UIBackgroundTaskIdentifier task = _task;
  os_unfair_lock_unlock(&_lock);
  return task;
}

@end

@interface RelayBackgroundTasks : RCTEventEmitter <RCTBridgeModule>
@end

@implementation RelayBackgroundTasks {
  NSMutableSet<NSNumber *> *_liveTasks;
  NSMutableSet<NSNumber *> *_expiredEarly;
  os_unfair_lock _lock;
}

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

- (instancetype)init {
  if (self = [super init]) {
    _liveTasks = [NSMutableSet new];
    _expiredEarly = [NSMutableSet new];
    _lock = OS_UNFAIR_LOCK_INIT;
  }
  return self;
}

- (NSArray<NSString *> *)supportedEvents {
  return @[ @"expired" ];
}

- (BOOL)addTask:(UIBackgroundTaskIdentifier)task {
  NSNumber *key = @(task);
  os_unfair_lock_lock(&_lock);
  BOOL expired = [_expiredEarly containsObject:key];
  [_expiredEarly removeObject:key];
  if (!expired) {
    [_liveTasks addObject:key];
  }
  os_unfair_lock_unlock(&_lock);
  return !expired;
}

- (BOOL)takeTask:(UIBackgroundTaskIdentifier)task {
  NSNumber *key = @(task);
  os_unfair_lock_lock(&_lock);
  BOOL live = [_liveTasks containsObject:key];
  [_liveTasks removeObject:key];
  os_unfair_lock_unlock(&_lock);
  return live;
}

- (void)endTask:(UIBackgroundTaskIdentifier)task {
  if (![self takeTask:task]) {
    return;
  }
  [[UIApplication sharedApplication] endBackgroundTask:task];
}

- (BOOL)takeExpiredTask:(UIBackgroundTaskIdentifier)task {
  NSNumber *key = @(task);
  os_unfair_lock_lock(&_lock);
  BOOL live = [_liveTasks containsObject:key];
  [_liveTasks removeObject:key];
  if (!live) {
    [_expiredEarly addObject:key];
  }
  os_unfair_lock_unlock(&_lock);
  return live;
}

- (void)expireTask:(UIBackgroundTaskIdentifier)task {
  if ([self takeExpiredTask:task]) {
    [self sendEventWithName:@"expired" body:@{@"id" : @(task)}];
  }
  [[UIApplication sharedApplication] endBackgroundTask:task];
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(beginBackgroundTask : (NSString *)name) {
  __weak RelayBackgroundTasks *weakSelf = self;
  RelayBackgroundTaskSlot *slot = [RelayBackgroundTaskSlot new];
  UIApplication *application = [UIApplication sharedApplication];
  UIBackgroundTaskIdentifier task =
      [application beginBackgroundTaskWithName:name
                             expirationHandler:^{
                               UIBackgroundTaskIdentifier assigned = [slot expire];
                               if (assigned == UIBackgroundTaskInvalid) {
                                 return;
                               }
                               RelayBackgroundTasks *strongSelf = weakSelf;
                               if (strongSelf == nil) {
                                 [[UIApplication sharedApplication] endBackgroundTask:assigned];
                                 return;
                               }
                               [strongSelf expireTask:assigned];
                             }];
  if (task == UIBackgroundTaskInvalid) {
    return @(-1);
  }
  if (![slot assign:task]) {
    [application endBackgroundTask:task];
    return @(-1);
  }
  if (![self addTask:task]) {
    return @(-1);
  }
  return @(task);
}

RCT_EXPORT_METHOD(endBackgroundTask : (double)taskId) {
  [self endTask:(UIBackgroundTaskIdentifier)taskId];
}

@end
