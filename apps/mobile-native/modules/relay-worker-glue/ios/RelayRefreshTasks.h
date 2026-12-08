#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

NS_ASSUME_NONNULL_BEGIN

@interface RelayRefreshTasks : RCTEventEmitter <RCTBridgeModule>
+ (void)registerLaunchHandler;
@end

NS_ASSUME_NONNULL_END
