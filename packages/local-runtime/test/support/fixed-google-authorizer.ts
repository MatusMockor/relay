import type {
  GoogleAuthorization,
  GoogleAuthorizeOptions,
  GoogleAuthorizer,
} from '../../src/oauth/google-authorizer';

export class FixedGoogleAuthorizer implements GoogleAuthorizer {
  readonly calls: GoogleAuthorizeOptions[] = [];
  private gate: Promise<void> = Promise.resolve();
  private release: () => void = () => undefined;

  constructor(private readonly authorization: GoogleAuthorization) {}

  holdUntilReleased(): () => void {
    this.gate = new Promise<void>((resolve) => {
      this.release = resolve;
    });
    return () => {
      this.release();
    };
  }

  async authorize(options: GoogleAuthorizeOptions = {}): Promise<GoogleAuthorization> {
    this.calls.push(options);
    await this.gate;
    return this.authorization;
  }
}
