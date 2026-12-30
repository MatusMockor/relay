import type { SourceFile } from '@relay/agent-launch';
import { type FakeT3Server, FixedClock } from '@relay/agent-launch/testing';
import { NotFoundError } from '@relay/engine';
import { DeviceSettingsStore, NamespacedSecretStore } from '@relay/local-runtime';
import {
  type ChatMessage,
  ChatMessageSchema,
  DeviceSettingsSchema,
  type LauncherChoice,
  type LauncherDraft,
  type LauncherMailMessage,
  type LauncherModelReference,
  LauncherMailMessageSchema,
  type LauncherSource,
  LauncherSourceSchema,
} from '@relay/shared/domain';
import type {
  IpcInvokeArgs,
  IpcInvokeChannel,
  IpcInvokeOutput,
  RelayBridge,
} from '@relay/shared/ipc';
import { expect } from 'vitest';
import { composeIpc } from '../../../src/main/composition/compose-ipc';
import { createLauncher } from '../../../src/main/launcher/create-launcher';
import type { LauncherFileReader } from '../../../src/main/launcher/source/launcher-file-reader';
import { EncryptedFileSecretStore } from '../../../src/main/secure/encrypted-file-secret-store';
import { JsonFile } from '../../../src/main/storage/json-file';
import { createRelayBridge } from '../../../src/preload/create-bridge';
import { InMemoryIpc } from '../in-memory-ipc';
import { AesTestCipher } from './aes-test-cipher';
import { createTestLogger } from './memory-log-sink';
import type { TempDir } from './temp-dir';

export const PAIRING_CODE = 'PAIR-1234';
export const CONVERSATION_ID = 'slack_T0TEAM_U0SELF:C0GENERAL';

export const choiceOf = (overrides: Partial<LauncherChoice> = {}): LauncherChoice => ({
  environmentId: 'env-local',
  projectId: 'project-1',
  folderPath: null,
  instanceId: 'agent-1',
  model: 'model-1',
  action: 'check',
  ...overrides,
});

export const slackMessage = (second: number, overrides: Partial<ChatMessage> = {}): ChatMessage => {
  const ts = `${String(1_798_534_800 + second)}.000100`;
  return ChatMessageSchema.parse({
    id: `${CONVERSATION_ID}:${ts}`,
    conversationId: CONVERSATION_ID,
    ts,
    threadTs: null,
    authorId: 'U0EVA',
    authorName: 'Eva',
    authorAvatarUrl: null,
    sentAt: new Date((1_798_534_800 + second) * 1000).toISOString(),
    editedAt: null,
    text: `Správa ${String(second)}`,
    blocks: [],
    reactions: [],
    files: [],
    replyCount: 0,
    latestReplyAt: null,
    isOwn: false,
    isSystem: false,
    alsoInChannel: false,
    ...overrides,
  });
};

export const slackSource = (
  messages: readonly ChatMessage[] = [slackMessage(1, { text: 'Export padá.' })],
): LauncherSource =>
  LauncherSourceSchema.parse({
    kind: 'slack',
    connection: { id: 'slack_T0TEAM_U0SELF', workspaceName: 'Acme' },
    conversation: { id: CONVERSATION_ID, kind: 'channel', name: 'vyvoj' },
    permalink: 'https://acme.slack.test/archives/C0GENERAL/p1',
    messages,
  });

export const mailMessage = (overrides: Partial<LauncherMailMessage> = {}): LauncherMailMessage => ({
  ...LauncherMailMessageSchema.parse({
    id: 'msg_1',
    from: { name: 'Eva', email: 'Eva@Klient.test' },
    date: '2026-12-29T08:00:00.000Z',
    snippet: 'Ukážka',
    textBody: 'Faktúra sa nedá stiahnuť.',
    htmlBody: null,
    complete: true,
    attachments: [],
  }),
  ...overrides,
});

export const mailSource = (
  messages: readonly LauncherMailMessage[] = [mailMessage()],
  sender: string | null = 'Eva@Klient.test',
): LauncherSource =>
  LauncherSourceSchema.parse({
    kind: 'mail',
    accountId: 'acc_work',
    threadId: 'thr_1',
    subject: 'Problém s faktúrou',
    sender: sender === null ? null : { name: 'Eva', email: sender },
    messages,
  });

class MemoryFileReader implements LauncherFileReader {
  constructor(private readonly files: ReadonlyMap<string, Uint8Array>) {}

  read(reference: string): Promise<SourceFile> {
    const bytes = this.files.get(reference);
    return bytes === undefined
      ? Promise.reject(new NotFoundError('File', reference))
      : Promise.resolve({ bytes, contentType: 'image/png' });
  }
}

export class LauncherHarness {
  readonly clock = new FixedClock('2026-12-29T10:00:00.000Z');
  readonly slackFiles = new Map<string, Uint8Array>();
  private bridge;
  private secrets: NamespacedSecretStore | null = null;

  constructor(
    private readonly dir: TempDir,
    readonly t3: FakeT3Server,
    private readonly cipher = new AesTestCipher(),
  ) {
    this.bridge = this.connect();
  }

  get rendererBridge(): RelayBridge {
    return this.bridge;
  }

  restart(): void {
    this.bridge = this.connect();
  }

  request<C extends IpcInvokeChannel>(channel: C, ...args: IpcInvokeArgs<C>) {
    return this.bridge.invoke(channel, ...args);
  }

  async call<C extends IpcInvokeChannel>(
    channel: C,
    ...args: IpcInvokeArgs<C>
  ): Promise<IpcInvokeOutput<C>> {
    const result = await this.bridge.invoke(channel, ...args);
    expect(result).toMatchObject({ ok: true });
    return (result as Extract<typeof result, { ok: true }>).data;
  }

  async enable(launcher = true): Promise<void> {
    await this.call('settings.device.set', { hiddenSources: launcher ? [] : ['t3'] });
  }

  signIn(options: { serverUrl?: string; allowEdits?: boolean } = {}) {
    this.t3.addPairingCode(PAIRING_CODE);
    return this.call('local.launcher.signIn', {
      serverUrl: options.serverUrl ?? this.t3.mcpUrl,
      pairingCode: PAIRING_CODE,
      allowEdits: options.allowEdits ?? false,
    });
  }

  async rewriteSession(change: (session: Record<string, unknown>) => unknown): Promise<void> {
    const raw = (await this.secrets?.get('t3-connection')) ?? null;
    expect(raw).not.toBeNull();
    const stored = JSON.parse(raw ?? '{}') as { session: Record<string, unknown> };
    await this.secrets?.set(
      't3-connection',
      JSON.stringify({ ...stored, session: change(stored.session) }),
    );
  }

  async grantFullAccess(): Promise<void> {
    for (const session of this.t3.state.sessions.values()) {
      session.access = 'full-access';
    }
    await this.rewriteSession((session) => ({ ...session, grantedMode: 'full-access' }));
  }

  open(source: LauncherSource = slackSource()): Promise<LauncherDraft> {
    return this.call('local.launcher.open', source);
  }

  catalog(environmentId = 'env-local', wanted: LauncherModelReference[] = []) {
    return this.call('local.launcher.catalog', { environmentId, wanted });
  }

  launch(
    draft: LauncherDraft,
    choice: LauncherChoice = choiceOf(),
    { remember = false, repeat = false }: { remember?: boolean; repeat?: boolean } = {},
  ) {
    return this.call('local.launcher.launch', {
      draftId: draft.draftId,
      choice,
      remember,
      repeat,
    });
  }

  private connect() {
    const secrets = new EncryptedFileSecretStore(this.dir.file('secrets.bin'), this.cipher);
    const deviceSettings = new DeviceSettingsStore(
      new JsonFile(this.dir.file('device-settings.json'), DeviceSettingsSchema),
    );
    const { logger } = createTestLogger();
    const launcherSecrets = new NamespacedSecretStore(secrets, 'launcher');
    this.secrets = launcherSecrets;
    const routers = composeIpc({
      app: {
        name: 'Relay',
        version: '0.1.0',
        isPackaged: false,
        platform: 'linux',
        electronVersion: '45.3.2',
      },
      logger,
      deviceSettings,
      secrets: new NamespacedSecretStore(secrets, 'renderer'),
      launcher: createLauncher({
        directory: this.dir.path,
        secrets: launcherSecrets,
        deviceSettings,
        files: { slack: new MemoryFileReader(this.slackFiles) },
        clock: this.clock,
        logger,
        launch: { delay: () => Promise.resolve(), lookupWaitsMs: [0, 0] },
      }).handlers,
    });
    return createRelayBridge(new InMemoryIpc(routers), () => 'stream-1');
  }
}
