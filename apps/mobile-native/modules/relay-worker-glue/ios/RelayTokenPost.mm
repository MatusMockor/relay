#import <React/RCTBridgeModule.h>

static const NSUInteger RelayTokenReplyMaxBytes = 65536;

@interface RelayTokenPostTask : NSObject <NSURLSessionDataDelegate>
- (instancetype)initWithResolve:(RCTPromiseResolveBlock)resolve;
@end

@implementation RelayTokenPostTask {
  RCTPromiseResolveBlock _resolve;
  NSMutableData *_body;
  NSInteger _status;
  NSString *_failure;
}

- (instancetype)initWithResolve:(RCTPromiseResolveBlock)resolve {
  if (self = [super init]) {
    _resolve = [resolve copy];
    _body = [NSMutableData new];
    _status = 0;
  }
  return self;
}

- (void)URLSession:(NSURLSession *)session
                          task:(NSURLSessionTask *)task
    willPerformHTTPRedirection:(NSHTTPURLResponse *)response
                    newRequest:(NSURLRequest *)request
             completionHandler:(void (^)(NSURLRequest *))completionHandler {
  _failure = @"redirect";
  completionHandler(nil);
}

- (void)URLSession:(NSURLSession *)session
              dataTask:(NSURLSessionDataTask *)dataTask
    didReceiveResponse:(NSURLResponse *)response
     completionHandler:(void (^)(NSURLSessionResponseDisposition))completionHandler {
  if (![response isKindOfClass:[NSHTTPURLResponse class]]) {
    _failure = @"network";
    completionHandler(NSURLSessionResponseCancel);
    return;
  }
  _status = ((NSHTTPURLResponse *)response).statusCode;
  if (_status >= 300 && _status < 400) {
    _failure = @"redirect";
    completionHandler(NSURLSessionResponseCancel);
    return;
  }
  if (response.expectedContentLength > (long long)RelayTokenReplyMaxBytes) {
    _failure = @"too_large";
    completionHandler(NSURLSessionResponseCancel);
    return;
  }
  completionHandler(NSURLSessionResponseAllow);
}

- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)dataTask didReceiveData:(NSData *)data {
  if (_body.length + data.length > RelayTokenReplyMaxBytes) {
    _failure = @"too_large";
    [dataTask cancel];
    return;
  }
  [_body appendData:data];
}

- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error {
  RCTPromiseResolveBlock resolve = _resolve;
  _resolve = nil;
  if (resolve == nil) {
    return;
  }
  if (_failure != nil) {
    resolve(@{@"failure" : _failure});
    return;
  }
  if (error != nil) {
    resolve(@{@"failure" : error.code == NSURLErrorTimedOut ? @"timeout" : @"network"});
    return;
  }
  NSString *body = [[NSString alloc] initWithData:_body encoding:NSUTF8StringEncoding];
  resolve(@{@"status" : @(_status), @"body" : body == nil ? @"" : body});
}

@end

static NSURLSession *RelayTokenSession(RelayTokenPostTask *delegate, NSTimeInterval timeout) {
  NSURLSessionConfiguration *configuration = [NSURLSessionConfiguration ephemeralSessionConfiguration];
  configuration.HTTPCookieStorage = nil;
  configuration.HTTPShouldSetCookies = NO;
  configuration.HTTPCookieAcceptPolicy = NSHTTPCookieAcceptPolicyNever;
  configuration.URLCache = nil;
  configuration.requestCachePolicy = NSURLRequestReloadIgnoringLocalCacheData;
  configuration.timeoutIntervalForRequest = timeout;
  configuration.timeoutIntervalForResource = timeout;
  return [NSURLSession sessionWithConfiguration:configuration delegate:delegate delegateQueue:nil];
}

static BOOL RelayIsHttpUrl(NSURL *url) {
  NSString *scheme = url.scheme.lowercaseString;
  return url.host.length > 0 && ([scheme isEqualToString:@"https"] || [scheme isEqualToString:@"http"]);
}

@interface RelayTokenPost : NSObject <RCTBridgeModule>
@end

@implementation RelayTokenPost

RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup {
  return NO;
}

RCT_EXPORT_METHOD(post : (NSString *)url body : (NSString *)body timeoutMs : (double)timeoutMs resolve : (
    RCTPromiseResolveBlock)resolve reject : (RCTPromiseRejectBlock)reject) {
  NSURL *target = [NSURL URLWithString:url];
  NSData *payload = [body dataUsingEncoding:NSUTF8StringEncoding];
  if (target == nil || !RelayIsHttpUrl(target) || payload == nil || !(timeoutMs > 0)) {
    reject(@"invalid_request", @"RelayTokenPost refused the request", nil);
    return;
  }
  NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:target];
  request.HTTPMethod = @"POST";
  request.HTTPBody = payload;
  request.HTTPShouldHandleCookies = NO;
  [request setValue:@"application/x-www-form-urlencoded" forHTTPHeaderField:@"Content-Type"];
  [request setValue:@"application/json" forHTTPHeaderField:@"Accept"];
  RelayTokenPostTask *delegate = [[RelayTokenPostTask alloc] initWithResolve:resolve];
  NSURLSession *session = RelayTokenSession(delegate, timeoutMs / 1000.0);
  [[session dataTaskWithRequest:request] resume];
  [session finishTasksAndInvalidate];
}

@end
