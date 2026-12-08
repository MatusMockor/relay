import type { MobileSession } from './mobile-session';

export type SessionKind = 'foreground' | 'background';

export type ComposeSession = (kind: SessionKind) => MobileSession;

export interface SessionHold {
  readonly session: MobileSession;
  release(): void;
}

export interface OwnedSession {
  acquire(kind: SessionKind): Promise<MobileSession>;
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

const replaceable = ({ boot, holders }: Owned): boolean => boot === 'failed' && holders === 0;

const shutDown = (owned: Owned): Promise<void> =>
  owned.session.connection.shutdown().catch(() => undefined);

export class SessionOwner implements OwnedSession {
  private owned: Owned | null = null;
  private composing: Promise<Owned> | null = null;
  private closing: Promise<void> = Promise.resolve();

  constructor(private readonly compose: ComposeSession) {}

  async acquire(kind: SessionKind): Promise<MobileSession> {
    return (await this.ownedFor(kind)).session;
  }

  async hold(kind: SessionKind): Promise<SessionHold> {
    const owned = await this.ownedFor(kind);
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
    if (this.owned !== null && !keptForRetry(this.owned)) {
      this.detach();
    }
    await this.closing;
  }

  async release(): Promise<void> {
    await this.composing?.catch(() => undefined);
    this.detach();
    await this.closing;
  }

  private ownedFor(kind: SessionKind): Promise<Owned> {
    if (this.owned !== null && replaceable(this.owned)) {
      this.detach();
    }
    if (this.owned !== null) {
      return Promise.resolve(this.owned);
    }
    this.composing ??= this.composeAfterClosing(kind);
    return this.composing;
  }

  private async composeAfterClosing(kind: SessionKind): Promise<Owned> {
    try {
      await this.closing;
      const owned = this.own(this.compose(kind));
      this.owned = owned;
      return owned;
    } finally {
      this.composing = null;
    }
  }

  private detach(): void {
    const { owned } = this;
    if (owned === null) {
      return;
    }
    this.owned = null;
    this.closing = this.closing.then(() => shutDown(owned));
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
