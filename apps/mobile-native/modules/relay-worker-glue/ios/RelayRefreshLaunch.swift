import ExpoModulesCore

public final class RelayRefreshLaunch: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    RelayRefreshTasks.registerLaunchHandler()
    return true
  }
}
