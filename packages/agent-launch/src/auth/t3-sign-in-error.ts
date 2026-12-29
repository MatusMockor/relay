export type T3SignInFailure = 'pairing-rejected' | 'unreachable' | 'protocol';

export class T3SignInError extends Error {
  override readonly name = 'T3SignInError';

  constructor(
    readonly failure: T3SignInFailure,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
