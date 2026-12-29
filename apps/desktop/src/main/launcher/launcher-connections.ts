import {
  type Clock,
  describeSession,
  OAuthClient,
  T3SignIn,
  T3SignInError,
} from '@relay/agent-launch';
import type { Logger } from '@relay/engine';
import type {
  LauncherConnection,
  LauncherSignInInput,
  LauncherSignInResult,
  LauncherSignOutResult,
} from '@relay/shared/domain';
import { toMcpUrl } from './t3/mcp-address';
import type { T3Connection, T3ConnectionStore } from './t3/t3-connection-store';

const MODES_WITH_EDITS: readonly string[] = ['auto-accept-edits', 'auto', 'full-access'];

export type SessionCommit = (write: () => Promise<void>) => Promise<void>;

const commitAtOnce: SessionCommit = (write) => write();

export class LauncherConnections {
  constructor(
    private readonly store: T3ConnectionStore,
    private readonly clock: Clock,
    private readonly logger: Logger,
    private readonly clientName: string,
  ) {}

  async current(): Promise<LauncherConnection> {
    return this.describe(await this.store.load());
  }

  async signIn(
    input: LauncherSignInInput,
    commit: SessionCommit = commitAtOnce,
  ): Promise<LauncherSignInResult> {
    const mcpUrl = toMcpUrl(input.serverUrl);
    const sessions = this.store.sessionsOf(mcpUrl);
    const previous = await this.store.load();
    const signIn = new T3SignIn({
      mcpUrl,
      store: { ...sessions, save: (session) => commit(() => sessions.save(session)) },
      clock: this.clock,
    });
    try {
      await signIn.signIn({
        pairingCode: input.pairingCode,
        access: input.allowEdits ? 'auto-accept-edits' : 'approval-required',
        clientName: this.clientName,
      });
    } catch (error) {
      if (!(error instanceof T3SignInError)) {
        throw error;
      }
      return { status: 'failed', reason: error.failure };
    }
    await this.revoke(previous);
    return { status: 'signed-in', connection: await this.current() };
  }

  async signOut(): Promise<LauncherSignOutResult> {
    const connection = await this.store.load();
    if (connection !== null) {
      await this.store.sessionsOf(connection.mcpUrl).clear();
    }
    return { revoked: await this.revoke(connection), connection: await this.current() };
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
      this.logger.warn('The T3 Code access was not revoked', { error });
      return false;
    }
  }

  private describe(connection: T3Connection | null): LauncherConnection {
    const serverUrl = connection?.mcpUrl ?? null;
    const session = connection?.session ?? null;
    const status = describeSession(session, serverUrl ?? '', this.clock.now());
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
