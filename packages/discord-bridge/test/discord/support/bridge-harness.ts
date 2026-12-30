import {
  CachedAgentDirectory,
  type LaunchChoice,
  ProjectRegistrar,
  T3McpClient,
  T3SessionService,
} from '@relay/agent-launch';
import {
  FixedClock,
  MemoryDefaultModelRepository,
  MemoryLaunchPreferenceRepository,
  MemoryMessageArchiveRepository,
  MemoryT3SessionStore,
} from '@relay/agent-launch/testing';
import { expect, vi } from 'vitest';
import {
  createDiscordBridge,
  type DiscordBridge,
  type DiscordBridgeOptions,
  type DiscordLogEvent,
  type GatewayFatalReason,
} from '../../../src/discord';
import { FakeDiscord } from './fake-discord';
import { APPLICATION_ID, click, OWNER_ID, type SentInteraction } from './interactions';
import { launchChoice } from './launch-choice';
import { MemoryAgentDirectory } from './memory-agent-directory';
import { MemoryAgentLauncher } from './memory-agent-launcher';
import { MemoryLaunchDetailsRepository } from './memory-launch-details-repository';
import { MemoryIdentifyWindowRepository } from './memory-identify-window-repository';
import { ResponseView } from './response-view';

export const BOT_TOKEN = 'fake-bot-token';
export const TEST_BACKOFF = { initialMs: 5, maximumMs: 20, identifySpacingMs: 0 };

export class BridgeHarness {
  readonly discord = new FakeDiscord();
  readonly directory = new MemoryAgentDirectory();
  readonly preferences = new MemoryLaunchPreferenceRepository();
  readonly defaultModels = new MemoryDefaultModelRepository();
  readonly archive = new MemoryMessageArchiveRepository();
  readonly details = new MemoryLaunchDetailsRepository();
  readonly identifyWindows = new MemoryIdentifyWindowRepository();
  readonly clock = new FixedClock('2026-12-29T12:00:00.000Z');
  readonly launcher = new MemoryAgentLauncher(this.clock);
  readonly log: DiscordLogEvent[] = [];
  readonly fatal: GatewayFatalReason[] = [];
  private running: DiscordBridge | null = null;

  async start(overrides: Partial<DiscordBridgeOptions> = {}): Promise<void> {
    await this.discord.listen();
    await this.bridge(overrides).start();
  }

  bridge(overrides: Partial<DiscordBridgeOptions> = {}): DiscordBridge {
    this.running = createDiscordBridge({
      token: BOT_TOKEN,
      applicationId: APPLICATION_ID,
      ownerId: OWNER_ID,
      directory: this.directory,
      registry: this.signedOutRegistry(),
      localFolders: null,
      launcher: this.launcher,
      preferences: this.preferences,
      defaultModels: this.defaultModels,
      archive: this.archive,
      details: this.details,
      identifyWindows: this.identifyWindows,
      clock: this.clock,
      log: { write: (event) => this.log.push(event) },
      onFatal: (reason) => this.fatal.push(reason),
      apiUrl: this.discord.apiUrl,
      backoff: TEST_BACKOFF,
      deferAfterMs: 150,
      ...overrides,
    });
    return this.running;
  }

  usedBefore(overrides: Partial<LaunchChoice> = {}): Promise<void> {
    return this.preferences.saveLastUsed(
      launchChoice({
        projectId: 'beta',
        instanceId: 'claude',
        model: 'opus',
        action: 'check',
        ...overrides,
      }),
      '2026-12-29T11:00:00.000Z',
    );
  }

  signedOutRegistry(): ProjectRegistrar {
    const { clock } = this;
    const mcpUrl = 'http://127.0.0.1:9/mcp';
    const sessions = new T3SessionService({ mcpUrl, store: new MemoryT3SessionStore(), clock });
    const client = new T3McpClient({ mcpUrl, tokens: sessions });
    const lists = new CachedAgentDirectory({ client, sessions, clock });
    return new ProjectRegistrar({ client, sessions, lists });
  }

  async stop(): Promise<void> {
    await this.running?.stop();
    await this.discord.close();
  }

  async send(interaction: SentInteraction): Promise<ResponseView> {
    this.discord.sendInteraction(interaction.payload);
    return this.response(interaction);
  }

  choose(view: ResponseView, field: string, label: string): Promise<ResponseView> {
    return this.chooseValue(view, field, view.value(field, label));
  }

  chooseValue(view: ResponseView, field: string, value: string): Promise<ResponseView> {
    return this.send(click(view.customId(field), [value]));
  }

  press(view: ResponseView, label: string): Promise<ResponseView> {
    return this.send(click(view.button(label).custom_id ?? ''));
  }

  async launch(view: ResponseView, label: string): Promise<ResponseView> {
    const pressed = click(view.button(label).custom_id ?? '');
    await this.send(pressed);
    return this.edited(pressed);
  }

  async response({ id }: SentInteraction): Promise<ResponseView> {
    await vi.waitFor(() => {
      expect(this.discord.callbacks(id)).toHaveLength(1);
    });
    return new ResponseView(this.discord.callbacks(id)[0]);
  }

  async edited({ token }: SentInteraction): Promise<ResponseView> {
    await vi.waitFor(() => {
      expect(this.discord.edits(token)).toHaveLength(1);
    });
    return new ResponseView(this.discord.edits(token)[0]);
  }
}

export const deferred = (): { promise: Promise<void>; resolve: () => void } => {
  let resolve = (): void => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
