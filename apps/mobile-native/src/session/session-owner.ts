import type { MobileSession } from './mobile-session';

export type SessionKind = 'foreground' | 'background';

export type ComposeSession = (kind: SessionKind) => MobileSession;

export interface SessionHold {
  readonly session: MobileSession;
  release(): void;
}

export interface OwnedSession {
  acquire(kind: SessionKind): MobileSession;
  releaseForRetry(): Promise<void>;
}

type BootState = 'booting' | 'ready' | 'failed';

interface Owned {
  readonly session: MobileSession;
  boot: BootState;
  holders: number;
}

const keptForRetry = ({ boot, holders }: Owned): boolean =>
  boot === 'ready' || (boot === 'booting' && holders > 0);

export class SessionOwner implements OwnedSession {
  private owned: Owned | null = null;

  constructor(private readonly compose: ComposeSession) {}

  acquire(kind: SessionKind): MobileSession {
    return this.ownedFor(kind).session;
  }

  hold(kind: SessionKind): SessionHold {
    const owned = this.ownedFor(kind);
    owned.holders += 1;
    let held = true;
    return {
      session: owned.session,
      release: () => {
        if (!held) {
          return;
        }
        held = false;
        owned.holders -= 1;
      },
    };
  }

  async releaseForRetry(): Promise<void> {
    if (this.owned === null || keptForRetry(this.owned)) {
      return;
    }
    await this.release();
  }

  async release(): Promise<void> {
    const { owned } = this;
    this.owned = null;
    await owned?.session.connection.shutdown();
  }

  private ownedFor(kind: SessionKind): Owned {
    this.owned ??= this.own(this.compose(kind));
    return this.owned;
  }

  private own(session: MobileSession): Owned {
    const owned: Owned = { session, boot: 'booting', holders: 0 };
    session.connection.ready.then(
      () => {
        owned.boot = 'ready';
      },
      () => {
        owned.boot = 'failed';
      },
    );
    return owned;
  }
}
