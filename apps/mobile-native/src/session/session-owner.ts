import type { MobileSession } from './mobile-session';

export type SessionKind = 'foreground' | 'background';

export type ComposeSession = (kind: SessionKind) => MobileSession;

export interface OwnedSession {
  acquire(kind: SessionKind): MobileSession;
  release(): Promise<void>;
}

export class SessionOwner implements OwnedSession {
  private session: MobileSession | null = null;

  constructor(private readonly compose: ComposeSession) {}

  acquire(kind: SessionKind): MobileSession {
    this.session ??= this.compose(kind);
    return this.session;
  }

  async release(): Promise<void> {
    const { session } = this;
    this.session = null;
    await session?.connection.shutdown();
  }
}
