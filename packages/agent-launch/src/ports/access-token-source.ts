export interface AccessTokenSource {
  accessToken(): Promise<string>;
}
