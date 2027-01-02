import {
  type AgentConfigChange,
  type AgentOverview,
  type AgentOverviewEvent,
  AgentOverviewEventSchema,
  type AgentOverviewSetup,
  type AgentRun,
  type AgentRunOpenRequest,
  AgentRunOpenRequestSchema,
  type AgentSignInInput,
  type AgentSignInState,
  type AgentSignInStatus,
  type AgentSourceSnapshot,
  EMPTY_AGENT_OVERVIEW_CONFIG,
  NO_RUN_FACTS,
  type SignInAgentSource,
} from '@relay/shared';
import {
  type IpcInvokeChannel,
  ipcInvokeChannels,
  type IpcResult,
  type IpcStreamHandlers,
  type RelayBridge,
} from '@relay/shared/ipc';
import { createSourceSetupHandlers } from '../../../main/handlers/source-setup-handlers';

const SIGNED_OUT: AgentSignInState = { status: 'signedOut', expiresAt: null };

export const agentRun = (input: Partial<AgentRun> & Pick<AgentRun, 'source' | 'id'>): AgentRun => ({
  ...NO_RUN_FACTS,
  title: input.id,
  state: 'working',
  project: null,
  machine: null,
  url: `https://${input.source}.example.test/${input.id}`,
  updatedAt: '2026-12-29T10:00:00.000Z',
  detail: null,
  work: null,
  ...input,
});

export const agentSnapshot = (
  input: Partial<AgentSourceSnapshot> & Pick<AgentSourceSnapshot, 'source'>,
): AgentSourceSnapshot => ({
  status: 'ok',
  detail: null,
  runs: [],
  limited: false,
  checkedAt: '2026-12-29T10:00:00.000Z',
  ...input,
});

export const outdated = (
  snapshot: AgentSourceSnapshot,
  status: AgentSourceSnapshot['status'] = 'offline',
): AgentSourceSnapshot => ({
  ...snapshot,
  status,
  runs: snapshot.runs.map((run) => ({ ...run, outdatedSince: snapshot.checkedAt })),
});

export class AgentBridgeStub {
  overview: AgentOverview = [];
  setup: AgentOverviewSetup = {
    config: EMPTY_AGENT_OVERVIEW_CONFIG,
    signIn: { t3: SIGNED_OUT, hermes: SIGNED_OUT },
  };
  failure: string | null = null;
  slackWorkspaces: readonly string[] = [];
  hasDiscordApplication = false;
  refreshes = 0;
  readonly changes: AgentConfigChange[] = [];
  readonly signIns: AgentSignInInput[] = [];
  private readonly viewers = new Set<IpcStreamHandlers<AgentOverviewEvent>>();
  private readonly followers = new Set<IpcStreamHandlers<AgentOverviewEvent>>();
  private readonly openers = new Set<IpcStreamHandlers<AgentRunOpenRequest>>();
  private readonly sources = createSourceSetupHandlers({
    chat: { services: { connections: { list: () => Promise.resolve(this.slackWorkspaces) } } },
    agentOverview: { setup: { read: () => Promise.resolve(this.setup) } },
    discordLaunch: { launch: { isSetUp: () => Promise.resolve(this.hasDiscordApplication) } },
  });

  readonly bridge: RelayBridge = {
    invoke: async (channel, ...args) => (await this.answer(channel, args[0])) as IpcResult<never>,
    subscribe: (channel, handlers, ..._args) => {
      if (!channel.startsWith('local.agents.')) {
        return () => undefined;
      }
      if (channel === 'local.agents.openRequested') {
        const opener = handlers as unknown as IpcStreamHandlers<AgentRunOpenRequest>;
        this.openers.add(opener);
        return () => {
          this.openers.delete(opener);
        };
      }
      const listeners = channel === 'local.agents.view' ? this.viewers : this.followers;
      const listener = handlers as unknown as IpcStreamHandlers<AgentOverviewEvent>;
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  get watching(): number {
    return this.viewers.size;
  }

  get awaitingOpens(): number {
    return this.openers.size;
  }

  get following(): number {
    return this.followers.size;
  }

  publish(event: AgentOverviewEvent): void {
    const parsed = AgentOverviewEventSchema.parse(event);
    [...this.viewers, ...this.followers].forEach((listener) => {
      listener.onEvent(parsed);
    });
  }

  requestOpen(request: AgentRunOpenRequest): void {
    const parsed = AgentRunOpenRequestSchema.parse(request);
    this.openers.forEach((opener) => {
      opener.onEvent(parsed);
    });
  }

  private answer(
    channel: IpcInvokeChannel,
    input: unknown,
  ): IpcResult<unknown> | Promise<IpcResult<unknown>> {
    const contract = ipcInvokeChannels[channel];
    if (channel === 'local.sources.setUp') {
      return this.sources[channel]().then((data) => ({
        ok: true,
        data: contract.output.parse(data),
      }));
    }
    const parsed = contract.input.safeParse(input);
    if (!parsed.success || !channel.startsWith('local.agents.')) {
      return { ok: false, error: { code: 'validation_failed', message: `Neplatné ${channel}` } };
    }
    if (this.failure !== null) {
      return { ok: false, error: { code: 'internal', message: this.failure } };
    }
    return { ok: true, data: contract.output.parse(this.handle(channel, parsed.data)) };
  }

  private handle(channel: IpcInvokeChannel, input: unknown): unknown {
    if (channel === 'local.agents.snapshot') {
      return this.overview;
    }
    if (channel === 'local.agents.refresh') {
      this.refreshes += 1;
      return this.overview;
    }
    if (channel === 'local.agents.configure') {
      const change = input as AgentConfigChange;
      this.changes.push(change);
      this.setup = {
        ...this.setup,
        config: { ...this.setup.config, [change.source]: change.config },
      };
    }
    if (channel === 'local.agents.signIn') {
      const signIn = input as AgentSignInInput;
      this.signIns.push(signIn);
      this.setStatus(signIn.source, 'signedIn');
    }
    if (channel === 'local.agents.signOut') {
      this.setStatus((input as { readonly source: SignInAgentSource }).source, 'signedOut');
    }
    return this.setup;
  }

  setStatus(
    source: SignInAgentSource,
    status: AgentSignInStatus,
    expiresAt: string | null = null,
  ): void {
    this.setup = {
      ...this.setup,
      signIn: { ...this.setup.signIn, [source]: { status, expiresAt } },
    };
  }
}
