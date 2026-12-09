#import "RelayRefreshRegistry.h"

#import <os/lock.h>

@implementation RelayRefreshTaskEntry {
  BGTask *_task;
  os_unfair_lock _lock;
}

- (instancetype)initWithTask:(BGTask *)task {
  if (self = [super init]) {
    _task = task;
    _startedAt = [[NSProcessInfo processInfo] systemUptime];
    _lock = OS_UNFAIR_LOCK_INIT;
  }
  return self;
}

- (BGTask *)claim {
  os_unfair_lock_lock(&_lock);
  BGTask *claimed = _task;
  _task = nil;
  os_unfair_lock_unlock(&_lock);
  return claimed;
}

@end

@implementation RelayRefreshRegistry {
  NSMutableDictionary<NSString *, RelayRefreshTaskEntry *> *_entries;
  NSString *_pending;
  os_unfair_lock _lock;
}

+ (instancetype)shared {
  static RelayRefreshRegistry *registry;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    registry = [RelayRefreshRegistry new];
  });
  return registry;
}

- (instancetype)init {
  if (self = [super init]) {
    _entries = [NSMutableDictionary new];
    _lock = OS_UNFAIR_LOCK_INIT;
  }
  return self;
}

- (void)admit:(RelayRefreshTaskEntry *)entry withId:(NSString *)taskId {
  os_unfair_lock_lock(&_lock);
  _entries[taskId] = entry;
  _pending = taskId;
  os_unfair_lock_unlock(&_lock);
}

- (RelayRefreshTaskEntry *)forget:(NSString *)taskId {
  os_unfair_lock_lock(&_lock);
  RelayRefreshTaskEntry *entry = _entries[taskId];
  [_entries removeObjectForKey:taskId];
  if ([_pending isEqualToString:taskId]) {
    _pending = nil;
  }
  os_unfair_lock_unlock(&_lock);
  return entry;
}

- (NSDictionary<NSString *, id> *)claimPending {
  os_unfair_lock_lock(&_lock);
  NSString *pending = _pending;
  RelayRefreshTaskEntry *entry = pending == nil ? nil : _entries[pending];
  _pending = nil;
  os_unfair_lock_unlock(&_lock);
  if (pending == nil || entry == nil) {
    return nil;
  }
  NSTimeInterval elapsed = MAX([[NSProcessInfo processInfo] systemUptime] - entry.startedAt, 0);
  return @{@"id" : pending, @"elapsedMs" : @(round(elapsed * 1000.0))};
}

@end
