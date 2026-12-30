import {
  type Clock,
  describeSession,
  OAuthClient,
  type T3Session,
  T3SignIn,
  T3SignInError,
} from '@relay/agent-launch';
import type { Logger } from '@relay/engine';
import { OAuthFlowError } from '@relay/local-runtime';
import type {
  LauncherConnection,
  LauncherSignInInput,
  LauncherSignInResult,
  LauncherSignOutResult,
} from '@relay/shared/domain';
import type { SignInAttempts } from './sign-in-attempts';
import { toMcpUrl } from './t3/mcp-address';
import type { T3Connection, T3ConnectionStore } from './t3/t3-connection-store';

const MODES_WITH_EDITS: readonly string[] = ['auto-accept-edits', 'auto', 'full-access'];

export type SessionCommit = (write: () => Promise<void>) => Promise<void>;

const commitAtOnce: SessionCommit = (write) => write();

const cancelled = () => new OAuthFlowError('Prihlásenie bolo zrušené.');

const assertCurrent = (signal: AbortSignal): void => {
  if (signal.aborted) {
    throw cancelled();
  }
};

export interface LauncherConnectionsDeps {
  readonly store: T3ConnectionStore;
  readonly attempts: SignInAttempts;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly clientName: string;
}

export class LauncherConnections {
  private changes: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: LauncherConnectionsDeps) {}

  async current(): Promise<LauncherConnection> {
    return this.describe(await this.deps.store.load());
  }

  signIn(
    input: LauncherSignInInput,
    commit: SessionCommit = commitAtOnce,
  ): Promise<LauncherSignInResult> {
    return this.deps.attempts.run((signal) => this.authorize(input, signal, commit));
  }

  cancelSignIn(): void {
    this.deps.attempts.cancel();
  }

  async signOut(): Promise<LauncherSignOutResult> {
    this.cancelSignIn();
    const connection = await this.exclusive(() => this.forget());
    return { revoked: await this.revoke(connection), connection: await this.current() };
  }

  private async authorize(
    input: LauncherSignInInput,
    signal: AbortSignal,
    commit: SessionCommit,
  ): Promise<LauncherSignInResult> {
    assertCurrent(signal);
    const mcpUrl = toMcpUrl(input.serverUrl);
    const sessions = this.deps.store.sessionsOf(mcpUrl);
    let replaced: T3Connection | null = null;
    const save = async (session: T3Session): Promise<void> => {
      const previous = await this.deps.store.load();
      assertCurrent(signal);
      await sessions.save(session);
      replaced = previous;
    };
    const signIn = new T3SignIn({
      mcpUrl,
      store: { ...sessions, save: (session) => commit(() => this.exclusive(() => save(session))) },
      clock: this.deps.clock,
    });
    try {
      await signIn.signIn({
        pairingCode: input.pairingCode,
        access: input.allowEdits ? 'auto-accept-edits' : 'approval-required',
        clientName: this.deps.clientName,
      });
    } catch (error) {
      if (!(error instanceof T3SignInError)) {
        throw error;
      }
      assertCurrent(signal);
      return { status: 'failed', reason: error.failure };
    }
    await this.revoke(replaced);
    return { status: 'signed-in', connection: await this.current() };
  }

  private async forget(): Promise<T3Connection | null> {
    const connection = await this.deps.store.load();
    if (connection !== null) {
      await this.deps.store.sessionsOf(connection.mcpUrl).clear();
    }
    return connection;
  }

  private exclusive<Result>(work: () => Promise<Result>): Promise<Result> {
    const next = this.changes.then(work);
    this.changes = next.catch(() => undefined);
    return next;
  }

  private async revoke(connection: T3Connection | null): Promise<boolean> {
    const session = connection?.session ?? null;
    if (session === null) {
      return true;
    }
    if (session.resource !== connection?.mcpUrl) {
      return false;
    }
    try {
      await new OAuthClient(new URL(session.resource).origin).revoke(session.accessToken);
      return true;
    } catch (error) {
      this.deps.logger.warn('The T3 Code access was not revoked', { error });
      return false;
    }
  }

  private describe(connection: T3Connection | null): LauncherConnection {
    const serverUrl = connection?.mcpUrl ?? null;
    const session = connection?.session ?? null;
    const status = describeSession(session, serverUrl ?? '', this.deps.clock.now());
    if (session === null || status.state === 'missing' || status.state === 'address-changed') {
      return { serverUrl, state: 'missing', expiresAt: null, allowsEdits: false };
    }
    return {
      serverUrl,
      state: status.state,
      expiresAt: status.expiresAt,
      allowsEdits: MODES_WITH_EDITS.includes(session.grantedMode),
    };
  }
}
