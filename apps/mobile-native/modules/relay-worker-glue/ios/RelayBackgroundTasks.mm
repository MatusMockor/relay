#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
#import <React/RCTUtils.h>
#import <UIKit/UIKit.h>

@interface RelayBackgroundTasks : RCTEventEmitter <RCTBridgeModule>
@end

@implementation RelayBackgroundTasks {
  NSMutableSet<NSNumber *> *_liveTasks;
}

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

- (instancetype)init {
  if (self = [super init]) {
    _liveTasks = [NSMutableSet new];
  }
  return self;
}

- (dispatch_queue_t)methodQueue {
  return dispatch_get_main_queue();
}

- (NSArray<NSString *> *)supportedEvents {
  return @[ @"expired" ];
}

- (void)endTask:(UIBackgroundTaskIdentifier)task {
  NSNumber *key = @(task);
  if (![_liveTasks containsObject:key]) {
    return;
  }
  [_liveTasks removeObject:key];
  [[UIApplication sharedApplication] endBackgroundTask:task];
}

- (void)expireTask:(UIBackgroundTaskIdentifier)task {
  if (![_liveTasks containsObject:@(task)]) {
    return;
  }
  [self sendEventWithName:@"expired" body:@{@"id" : @(task)}];
  [self endTask:task];
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(beginBackgroundTask : (NSString *)name) {
  __block UIBackgroundTaskIdentifier begun = UIBackgroundTaskInvalid;
  __weak RelayBackgroundTasks *weakSelf = self;
  RCTUnsafeExecuteOnMainQueueSync(^{
    RelayBackgroundTasks *strongSelf = weakSelf;
    if (strongSelf == nil) {
      return;
    }
    __block UIBackgroundTaskIdentifier task = UIBackgroundTaskInvalid;
    task = [[UIApplication sharedApplication] beginBackgroundTaskWithName:name
                                                        expirationHandler:^{
                                                          [weakSelf expireTask:task];
                                                        }];
    if (task != UIBackgroundTaskInvalid) {
      [strongSelf->_liveTasks addObject:@(task)];
    }
    begun = task;
  });
  return begun == UIBackgroundTaskInvalid ? @(-1) : @(begun);
}

RCT_EXPORT_METHOD(endBackgroundTask : (double)taskId) {
  [self endTask:(UIBackgroundTaskIdentifier)taskId];
}

@end
