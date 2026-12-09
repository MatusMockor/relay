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

interface Waiter {
  readonly holds: boolean;
  counted: boolean;
}

const keptForRetry = ({ boot, holders }: Owned): boolean =>
  boot === 'ready' || (boot === 'booting' && holders > 0);

const replaceable = ({ boot, holders }: Owned): boolean => boot === 'failed' && holders === 0;

const shutDown = (owned: Owned): Promise<void> =>
  owned.session.connection.shutdown().catch(() => undefined);

const notComposed = (): Error => new Error('The session was not composed');

const leaseOf = (owned: Owned): SessionHold => {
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
};

export class SessionOwner implements OwnedSession {
  private owned: Owned | null = null;
  private composing: Promise<Owned | null> | null = null;
  private closing: Promise<void> = Promise.resolve();
  private readonly waiting = new Set<Waiter>();

  constructor(private readonly compose: ComposeSession) {}

  async acquire(kind: SessionKind): Promise<MobileSession> {
    const owned = this.usable();
    if (owned !== null) {
      return owned.session;
    }
    const composed = await this.composeFor(kind, { holds: false, counted: false });
    if (composed === null) {
      return Promise.reject(notComposed());
    }
    return composed.session;
  }

  hold(kind: SessionKind, stopped?: AbortSignal): Promise<SessionHold> {
    const owned = this.usable();
    if (owned !== null) {
      owned.holders += 1;
      return Promise.resolve(leaseOf(owned));
    }
    if (stopped?.aborted === true) {
      return Promise.reject(notComposed());
    }
    const waiter: Waiter = { holds: true, counted: false };
    const giveUp = (): void => {
      this.waiting.delete(waiter);
    };
    stopped?.addEventListener('abort', giveUp, { once: true });
    return this.composeFor(kind, waiter).then((composed) => {
      stopped?.removeEventListener('abort', giveUp);
      if (composed === null || !waiter.counted) {
        return Promise.reject(notComposed());
      }
      return leaseOf(composed);
    });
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

  private usable(): Owned | null {
    if (this.owned !== null && replaceable(this.owned)) {
      this.detach();
    }
    return this.owned;
  }

  private composeFor(kind: SessionKind, waiter: Waiter): Promise<Owned | null> {
    this.waiting.add(waiter);
    this.composing ??= this.composeAfterClosing(kind);
    return this.composing;
  }

  private async composeAfterClosing(kind: SessionKind): Promise<Owned | null> {
    try {
      await this.closing;
      if (this.waiting.size === 0) {
        return null;
      }
      const owned = this.own(this.compose(kind));
      this.waiting.forEach((waiter) => {
        waiter.counted = true;
        owned.holders += waiter.holds ? 1 : 0;
      });
      this.owned = owned;
      return owned;
    } finally {
      this.waiting.clear();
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
