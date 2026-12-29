import type {
  DiscordLaunchChange,
  DiscordLaunchCheck,
  DiscordLaunchFound,
  DiscordLaunchRegistration,
  DiscordLaunchSaveInput,
  DiscordLaunchService,
  DiscordLaunchState,
  DiscordLaunchVerification,
  LaunchAgentOption,
  LauncherModelReference,
} from '@relay/shared';
import {
  type IpcInvokeChannel,
  type IpcInvokeInput,
  ipcInvokeChannels,
  type IpcResult,
  type IpcStreamHandlers,
  type RelayBridge,
} from '@relay/shared/ipc';

export const APPLICATION_ID = '100000000000000001';
export const OWNER_ID = '100000000000000002';
export const SERVER_URL = 'http://127.0.0.1:3773/mcp';

const PREFIX = 'local.discordLaunch.';

export const foundApplication = (
  input: Partial<DiscordLaunchFound> = {},
): DiscordLaunchVerification => ({
  status: 'found',
  verificationId: 'verification-1',
  source: 'token',
  application: { id: APPLICATION_ID, name: 'Môj most' },
  owner: { kind: 'user', id: OWNER_ID, name: 'Jana (jana)' },
  knownOwnerId: null,
  historyOwnerId: null,
  concerns: [],
  ...input,
});

export const service = (input: Partial<DiscordLaunchService> = {}): DiscordLaunchService => ({
  state: 'off',
  waitsUntil: null,
  retryAt: null,
  connectingSince: null,
  lastProblem: null,
  ...input,
});

export const savedApplication = {
  id: APPLICATION_ID,
  name: 'Môj most',
  ownerId: OWNER_ID,
  installUrl: `https://discord.com/oauth2/authorize?client_id=${APPLICATION_ID}`,
  commandsRegistered: false,
};

export const signedIn = {
  serverUrl: SERVER_URL,
  state: 'active' as const,
  expiresAt: '2027-01-20T10:00:00.000Z',
  allowsEdits: false,
};

export const agent = (model: string): LaunchAgentOption => ({
  instanceId: 'agent-1',
  provider: 'Pracovný agent',
  driverKind: 'codex',
  model,
  modelName: `Model ${model}`,
  label: `Pracovný agent - Model ${model}`,
  vendor: null,
});

export class DiscordLaunchBridgeStub {
  state: DiscordLaunchState = {
    application: null,
    connection: { serverUrl: null, state: 'missing', expiresAt: null, allowsEdits: false },
    defaultServerUrl: SERVER_URL,
    enabled: false,
    service: service(),
    canTakeOver: false,
  };
  verification = foundApplication();
  changes: DiscordLaunchChange[] = [];
  reportsChanges = true;
  registration: DiscordLaunchRegistration = {
    status: 'registered',
    commands: ['Skontrolovať v kóde', 'Pridať do výberu'],
  };
  checks: DiscordLaunchCheck[] = [];
  agents: LaunchAgentOption[] = [];
  defaultModel: LauncherModelReference | null = null;
  failure: string | null = null;
  readonly calls: { readonly channel: string; readonly input: unknown }[] = [];
  private readonly followers = new Set<IpcStreamHandlers<{ type: 'changed' }>>();

  readonly bridge: RelayBridge = {
    invoke: (channel, ...args) =>
      Promise.resolve(this.answer(channel, args[0]) as IpcResult<never>),
    subscribe: (_channel, handlers, ..._args) => {
      const listener = handlers as unknown as IpcStreamHandlers<{ type: 'changed' }>;
      this.followers.add(listener);
      return () => {
        this.followers.delete(listener);
      };
    },
  };

  change(state: Partial<DiscordLaunchState>): void {
    this.state = { ...this.state, ...state };
    if (!this.reportsChanges) {
      return;
    }
    this.followers.forEach((listener) => {
      listener.onEvent({ type: 'changed' });
    });
  }

  sent(action: string): unknown[] {
    return this.calls
      .filter(({ channel }) => channel === `${PREFIX}${action}`)
      .map(({ input }) => input);
  }

  private answer(channel: IpcInvokeChannel, input: unknown): IpcResult<unknown> {
    const contract = ipcInvokeChannels[channel];
    const parsed = contract.input.safeParse(input);
    if (!parsed.success || !channel.startsWith(PREFIX)) {
      return { ok: false, error: { code: 'validation_failed', message: `Neplatné ${channel}` } };
    }
    this.calls.push({ channel, input: parsed.data });
    if (this.failure !== null) {
      return { ok: false, error: { code: 'conflict', message: this.failure } };
    }
    return { ok: true, data: contract.output.parse(this.handle(channel, parsed.data)) };
  }

  private handle(channel: IpcInvokeChannel, input: unknown): unknown {
    const handlers: Partial<Record<IpcInvokeChannel, () => unknown>> = {
      'local.discordLaunch.verify': () => this.verification,
      'local.discordLaunch.save': () => this.save(input as DiscordLaunchSaveInput),
      'local.discordLaunch.registerCommands': () => this.registration,
      'local.discordLaunch.doctor': () => this.checks,
      'local.discordLaunch.signIn': () => {
        this.change({ connection: signedIn });
        return { status: 'signed-in', connection: signedIn };
      },
      'local.discordLaunch.setEnabled': () => {
        this.change(input as IpcInvokeInput<'local.discordLaunch.setEnabled'>);
        return this.state;
      },
      'local.discordLaunch.models': () => ({ agents: this.agents, failure: null }),
      'local.discordLaunch.defaultModel': () => this.defaultModel,
      'local.discordLaunch.setDefaultModel': () => {
        this.defaultModel = input as LauncherModelReference;
        return this.defaultModel;
      },
    };
    return (handlers[channel] ?? (() => this.state))();
  }

  private save({ confirmed }: DiscordLaunchSaveInput): unknown {
    if (this.changes.length > 0 && !confirmed) {
      return { status: 'confirmation-required', changes: this.changes };
    }
    this.change({ application: savedApplication, canTakeOver: false });
    return { status: 'saved', state: this.state };
  }
}
