import { ProviderError } from '../../errors';

export type FailureRecorder = (uid: number, reason: string) => Promise<void>;

interface HeldFailure {
  readonly uid: number;
  readonly reason: string;
}

export class PassFailures {
  private readonly held: HeldFailure[] = [];
  private first: HeldFailure | null = null;
  private succeeded = false;

  constructor(private readonly recorder: FailureRecorder) {}

  async failed(uid: number, reason: string): Promise<boolean> {
    this.first ??= { uid, reason };
    if (!this.succeeded) {
      this.held.push({ uid, reason });
      return false;
    }
    await this.recorder(uid, reason);
    return true;
  }

  async success(): Promise<void> {
    if (this.succeeded) {
      return;
    }
    this.succeeded = true;
    for (const failure of this.held.splice(0)) {
      await this.recorder(failure.uid, failure.reason);
    }
  }

  finish(): Promise<void> {
    if (this.succeeded || this.first === null) {
      return Promise.resolve();
    }
    return Promise.reject(new ProviderError(this.first.reason));
  }
}
