import type { MobileSession } from './mobile-session';

export type SessionKind = 'foreground' | 'background';

export type ComposeSession = (kind: SessionKind) => MobileSession;

export interface OwnedSession {
  acquire(kind: SessionKind): MobileSession;
  releaseFailedBoot(): Promise<void>;
}

interface Owned {
  readonly session: MobileSession;
  bootFailed: boolean;
}

export class SessionOwner implements OwnedSession {
  private owned: Owned | null = null;

  constructor(private readonly compose: ComposeSession) {}

  acquire(kind: SessionKind): MobileSession {
    this.owned ??= this.own(this.compose(kind));
    return this.owned.session;
  }

  async releaseFailedBoot(): Promise<void> {
    if (this.owned?.bootFailed !== true) {
      return;
    }
    await this.release();
  }

  async release(): Promise<void> {
    const { owned } = this;
    this.owned = null;
    await owned?.session.connection.shutdown();
  }

  private own(session: MobileSession): Owned {
    const owned: Owned = { session, bootFailed: false };
    session.connection.ready.catch(() => {
      owned.bootFailed = true;
    });
    return owned;
  }
}
