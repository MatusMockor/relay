import {
  HttpsFileFetcher,
  ImageAttacher,
  LaunchService,
  T3McpClient,
  T3SessionService,
} from '@relay/agent-launch';
import { FakeT3Server, MemoryT3SessionStore } from '@relay/agent-launch/testing';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { DiscordBridge, DiscordBridgeOptions } from '../src/discord';
import { SqliteLaunchRecordRepository, openBridgeDatabase } from '../src/persistence';
import { BridgeHarness } from './discord/support/bridge-harness';
import { CHANNEL_ID, checkCommand, click, discordMessage } from './discord/support/interactions';
import { LOCAL, project } from './discord/support/memory-agent-directory';
import type { ResponseView } from './discord/support/response-view';
import { temporaryDirectory } from './support/temporary-directory';

const LAUNCH = 't3_thread_launch';

class RestartingBridge {
  readonly harness = new BridgeHarness();
  private readonly sessionStore: MemoryT3SessionStore;

  private constructor(
    readonly t3: FakeT3Server,
    private readonly dataDir: string,
  ) {
    this.sessionStore = new MemoryT3SessionStore({
      accessToken: t3.issueToken('auto-accept-edits'),
      expiresAt: '2027-01-28T10:00:00.000Z',
      environmentId: LOCAL,
      resource: t3.mcpUrl,
      grantedMode: 'auto-accept-edits',
    });
    this.harness.directory.projectLists.set(LOCAL, [project(LOCAL, 'project-1')]);
    this.harness.directory.agentList = [
      { instanceId: 'agent-1', model: 'model-1', label: 'Agent' },
    ];
  }

  static async create(): Promise<RestartingBridge> {
    const t3 = await FakeT3Server.start();
    const bridge = new RestartingBridge(t3, await temporaryDirectory());
    await bridge.harness.discord.listen();
    onTestFinished(async () => {
      await bridge.harness.stop();
      await t3.stop();
    });
    return bridge;
  }

  async start(options: Partial<DiscordBridgeOptions> = {}): Promise<{ stop: () => Promise<void> }> {
    const database = await openBridgeDatabase(this.dataDir);
    const { clock } = this.harness;
    const sessions = new T3SessionService({
      mcpUrl: this.t3.mcpUrl,
      store: this.sessionStore,
      clock,
    });
    const client = new T3McpClient({ mcpUrl: this.t3.mcpUrl, tokens: sessions });
    const launcher = new LaunchService({
      client,
      sessions,
      records: new SqliteLaunchRecordRepository(database.db),
      images: new ImageAttacher(client, new HttpsFileFetcher({ allowedHosts: {} })),
      clock,
      lookupWaitsMs: [0],
    });
    const bridge: DiscordBridge = this.harness.bridge({ launcher, ...options });
    await bridge.start();
    return {
      stop: async () => {
        await bridge.stop();
        database.close();
        clock.advance(1000);
      },
    };
  }

  async open(): Promise<ResponseView> {
    const view = await this.harness.send(checkCommand(discordMessage('71', 'prosím pozri')));
    if (view.selected('project') !== undefined) {
      return view;
    }
    return this.harness.choose(view, 'project', 'Projekt project-1');
  }

  async launch(customId: string): Promise<ResponseView> {
    const pressed = click(customId);
    await this.harness.send(pressed);
    return this.harness.edited(pressed);
  }
}

describe('two pickers of the same message', () => {
  it('start one thread when both are confirmed at once', async () => {
    const bridge = await RestartingBridge.create();
    const { stop } = await bridge.start();
    const views = [await bridge.open(), await bridge.open()];

    const results = await Promise.all(views.map((view) => bridge.launch(view.customId('start'))));
    await stop();

    expect(bridge.t3.callsTo(LAUNCH)).toHaveLength(1);
    const texts = results.map(({ text }) => text);
    expect(texts.filter((text) => text.includes('Vlákno beží'))).toHaveLength(1);
    expect(texts.filter((text) => text.includes('už vzniklo vlákno'))).toHaveLength(1);
  });
});

describe('a bridge that stopped before it saved the result of a launch', () => {
  it('still remembers the choice the owner asked for', async () => {
    const bridge = await RestartingBridge.create();
    const first = await bridge.start();
    bridge.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 1 });
    await bridge.launch((await bridge.open()).customId('start-remember'));
    await first.stop();

    const second = await bridge.start();
    await bridge.open();
    await second.stop();

    const { archive, preferences } = bridge.harness;
    await expect(preferences.forContainer('discord', CHANNEL_ID)).resolves.toMatchObject({
      projectId: 'project-1',
    });
    await expect(archive.search('prosím', 5)).resolves.toHaveLength(1);
  });

  it('finishes the archive and the choice that failed after the thread started', async () => {
    const bridge = await RestartingBridge.create();
    const { archive, preferences } = bridge.harness;
    archive.refusal = new Error('disk full');
    preferences.refusal = new Error('disk full');
    const first = await bridge.start();
    const started = await bridge.launch((await bridge.open()).customId('start-remember'));
    expect(started.text).toContain('Vlákno beží');
    await first.stop();
    archive.refusal = null;
    preferences.refusal = null;

    const second = await bridge.start();
    await bridge.open();
    await second.stop();

    await expect(archive.search('prosím', 5)).resolves.toHaveLength(1);
    const saved = { projectId: 'project-1' };
    await expect(preferences.lastUsed()).resolves.toMatchObject(saved);
    await expect(preferences.forContainer('discord', CHANNEL_ID)).resolves.toMatchObject(saved);
    expect(bridge.t3.callsTo(LAUNCH)).toHaveLength(1);

    archive.refusal = new Error('written twice');
    const third = await bridge.start();
    const failures = bridge.harness.log.length;
    await bridge.open();
    await third.stop();
    const repeated = bridge.harness.log.slice(failures);
    expect(repeated.map(({ event }) => event)).not.toContain('persistence-failed');
  });

  it('keeps warning about a second start when only the first thread is found', async () => {
    const bridge = await RestartingBridge.create();
    const { stop } = await bridge.start({ deferAfterMs: 2_000 });
    bridge.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 1 });
    const unsure = await bridge.launch((await bridge.open()).customId('start'));
    bridge.harness.clock.advance(1000);
    bridge.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 2 });
    const again = await bridge.launch(unsure.customId('start-anyway'));

    const verified = await bridge.harness.press(again, 'Overiť znova');
    const settled = await bridge.harness.press(verified, 'Overiť znova');
    await stop();

    const [first, second] = bridge.t3.threads.map(({ threadId }) => encodeURIComponent(threadId));
    expect(verified.text).toContain('Z tejto správy už vzniklo vlákno');
    expect(verified.text).toContain('Toto zadanie možno už beží');
    expect(verified.button('Otvoriť vlákno').url).toContain(first);
    expect(verified.has('start-anyway')).toBe(true);
    expect(settled.text).not.toContain('Toto zadanie možno už beží');
    expect(settled.button('Otvoriť vlákno').url).toContain(second);
    expect(bridge.t3.callsTo(LAUNCH)).toHaveLength(2);
  });

  it('shows the thread T3 Code already started', async () => {
    const bridge = await RestartingBridge.create();
    const first = await bridge.start();
    bridge.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 1 });
    await bridge.launch((await bridge.open()).customId('start'));
    await first.stop();

    const second = await bridge.start();
    const reopened = await bridge.open();
    await second.stop();

    expect(reopened.text).toContain('Z tejto správy už vzniklo vlákno');
    expect(reopened.button('Otvoriť vlákno').url).toContain(
      encodeURIComponent(bridge.t3.threads[0]?.threadId ?? 'missing'),
    );
    expect(bridge.t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('knows about a launch that did not finish within the time to stop', async () => {
    const bridge = await RestartingBridge.create();
    const first = await bridge.start({ stopGraceMs: 200 });
    bridge.t3.failNext(LAUNCH, { type: 'delay', milliseconds: 1_000 });
    const pressed = click((await bridge.open()).customId('start'));
    await bridge.harness.send(pressed);
    await vi.waitFor(() => {
      expect(bridge.t3.callsTo(LAUNCH)).toHaveLength(1);
    });
    await first.stop();
    expect(bridge.harness.log).toContainEqual({ event: 'work-abandoned', count: 1 });
    await vi.waitFor(() => {
      expect(bridge.t3.threads).toHaveLength(1);
    }, 3_000);

    const second = await bridge.start();
    const reopened = await bridge.open();
    await second.stop();

    expect(reopened.text).toContain('Z tejto správy už vzniklo vlákno');
    expect(bridge.t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('starts another thread only after the explicit confirmation', async () => {
    const bridge = await RestartingBridge.create();
    const first = await bridge.start();
    bridge.t3.failNext(LAUNCH, { type: 'drop-before-run' });
    await bridge.launch((await bridge.open()).customId('start'));
    await first.stop();

    const second = await bridge.start();
    const warned = await bridge.open();
    expect(warned.text).toContain('Toto zadanie možno už beží');
    expect(warned.has('start')).toBe(false);
    expect(bridge.t3.threads).toHaveLength(0);
    const started = await bridge.launch(warned.button('Spustiť aj tak').custom_id ?? '');
    bridge.harness.clock.advance(1000);
    const next = await bridge.open();
    await second.stop();

    expect(started.text).toContain('Vlákno beží');
    expect(bridge.t3.threads).toHaveLength(1);
    expect(next.text).not.toContain('Toto zadanie možno už beží');
    expect(next.button('Spustiť ďalšie').disabled).toBe(false);
  });
});
