#import <BackgroundTasks/BackgroundTasks.h>
#import <Foundation/Foundation.h>

@class RelayRefreshTasks;

NS_ASSUME_NONNULL_BEGIN

@interface RelayRefreshTaskEntry : NSObject
@property(nonatomic, readonly) NSTimeInterval startedAt;
- (instancetype)initWithTask:(BGTask *)task;
- (nullable BGTask *)claim;
@end

@interface RelayRefreshRegistry : NSObject
@property(atomic, weak, nullable) RelayRefreshTasks *emitter;
+ (instancetype)shared;
- (void)admit:(RelayRefreshTaskEntry *)entry withId:(NSString *)taskId;
- (nullable RelayRefreshTaskEntry *)forget:(NSString *)taskId;
- (nullable NSDictionary<NSString *, id> *)claimPending;
@end

NS_ASSUME_NONNULL_END
