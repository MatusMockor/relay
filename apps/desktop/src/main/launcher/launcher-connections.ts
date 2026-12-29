import { type Clock, describeSession, T3SignIn, T3SignInError } from '@relay/agent-launch';
import type {
  LauncherConnection,
  LauncherSignInInput,
  LauncherSignInResult,
} from '@relay/shared/domain';
import { toMcpUrl } from './t3/mcp-address';
import type { T3Connection, T3ConnectionStore } from './t3/t3-connection-store';
import { T3_CLIENT_NAME } from './t3/t3-runtimes';

const MODES_WITH_EDITS: readonly string[] = ['auto-accept-edits', 'auto', 'full-access'];

export class LauncherConnections {
  constructor(
    private readonly store: T3ConnectionStore,
    private readonly clock: Clock,
  ) {}

  async current(): Promise<LauncherConnection> {
    return this.describe(await this.store.load());
  }

  async signIn(input: LauncherSignInInput): Promise<LauncherSignInResult> {
    const mcpUrl = toMcpUrl(input.serverUrl);
    const signIn = new T3SignIn({
      mcpUrl,
      store: this.store.sessionsOf(mcpUrl),
      clock: this.clock,
    });
    try {
      await signIn.signIn({
        pairingCode: input.pairingCode,
        access: input.allowEdits ? 'auto-accept-edits' : 'approval-required',
        clientName: T3_CLIENT_NAME,
      });
    } catch (error) {
      if (!(error instanceof T3SignInError)) {
        throw error;
      }
      return { status: 'failed', reason: error.failure };
    }
    return { status: 'signed-in', connection: await this.current() };
  }

  async signOut(): Promise<LauncherConnection> {
    const connection = await this.store.load();
    if (connection !== null) {
      await this.store.sessionsOf(connection.mcpUrl).clear();
    }
    return this.current();
  }

  private describe(connection: T3Connection | null): LauncherConnection {
    const session = connection?.session ?? null;
    return {
      serverUrl: connection?.mcpUrl ?? null,
      state: describeSession(session, this.clock.now()).state,
      expiresAt: session?.expiresAt ?? null,
      allowsEdits: session !== null && MODES_WITH_EDITS.includes(session.grantedMode),
    };
  }
}
