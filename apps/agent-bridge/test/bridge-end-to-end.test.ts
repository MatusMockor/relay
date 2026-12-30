import { fakeProject, fakeProvider } from '@relay/agent-launch/testing';
import {
  openBridgeDatabase,
  SqliteLaunchPreferenceRepository,
  SqliteLaunchRecordRepository,
  SqliteMessageArchiveRepository,
} from '@relay/discord-bridge';
import {
  CHANNEL_ID,
  checkCommand,
  click,
  discordMessage,
  selectCommand,
  type SentInteraction,
} from '@relay/discord-bridge/testing';
import { ResponseView } from '@relay/discord-bridge/testing/vitest';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { BOT_TOKEN, CliHarness, type CliRun } from './support/cli-harness';

const FIRST = discordMessage('800000000000000001', 'Export padá na prázdnom dátume');
const SECOND = discordMessage('800000000000000002', 'Deje sa to iba v noci', {
  timestamp: '2026-12-29T10:05:00.000000+00:00',
});

class RunningBridge {
  private constructor(
    private readonly harness: CliHarness,
    readonly process: CliRun,
  ) {}

  static async start(harness: CliHarness): Promise<RunningBridge> {
    const bridge = new RunningBridge(harness, harness.run(['start']));
    onTestFinished(() => bridge.stop().then(() => undefined));
    await vi.waitFor(() => {
      expect(bridge.process.stdout.text).toContain('"event":"gateway-ready"');
    });
    return bridge;
  }

  stop(signal = 'SIGTERM'): Promise<number> {
    this.process.signals.emit(signal, signal);
    return this.process.exitCode;
  }

  async send(interaction: SentInteraction): Promise<ResponseView> {
    this.harness.discord.sendInteraction(interaction.payload);
    return vi.waitFor(() => {
      const [callback] = this.harness.discord.callbacks(interaction.id);
      expect(callback).toBeDefined();
      return new ResponseView(callback);
    });
  }

  async pick(message: typeof FIRST): Promise<ResponseView> {
    const picker = await this.send(checkCommand(message));
    const project = picker.value('project', 'Ukážkový projekt');
    return this.send(click(picker.customId('project'), [project]));
  }

  async result(interaction: SentInteraction): Promise<ResponseView> {
    return vi.waitFor(() => {
      const [edit] = this.harness.discord.edits(interaction.token);
      expect(edit).toBeDefined();
      return new ResponseView(edit);
    });
  }
}

const signedIn = async (): Promise<CliHarness> => {
  const harness = await CliHarness.start();
  expect(await harness.signIn('--allow-edits')).toBe(0);
  return harness;
};

describe('agent-bridge start', () => {
  it('turns selected Discord messages into one T3 thread and remembers the choice', async () => {
    const harness = await signedIn();
    const bridge = await RunningBridge.start(harness);

    await bridge.send(selectCommand(SECOND));
    const picker = await bridge.pick(FIRST);
    const updated = await bridge.send(click(picker.customId('action'), ['fix']));
    const start = click(updated.customId('start-remember'));
    await bridge.send(start);
    const result = await bridge.result(start);

    expect(harness.t3.threads).toHaveLength(1);
    const [thread] = harness.t3.threads;
    expect(thread).toMatchObject({
      projectId: 'project-1',
      runtimeMode: 'auto-accept-edits',
      interactionMode: 'default',
      workspaceStrategy: { type: 'worktree' },
    });
    const prompt = thread?.message ?? '';
    expect(prompt).toContain('Ukážkový projekt');
    expect(prompt.indexOf('Export padá')).toBeGreaterThan(0);
    expect(prompt.indexOf('Deje sa to')).toBeGreaterThan(prompt.indexOf('Export padá'));
    expect(result.text).toContain('Vlákno beží v projekte Ukážkový projekt.');
    expect(result.button('Otvoriť vlákno').url).toContain(
      encodeURIComponent(thread?.threadId ?? 'missing'),
    );

    expect(await bridge.stop()).toBe(0);
    const database = await openBridgeDatabase(harness.dataDir);
    onTestFinished(() => {
      database.close();
    });
    const record = await new SqliteLaunchRecordRepository(database.db).find(
      thread?.clientRequestId ?? '',
    );
    expect(record?.outcome).toMatchObject({ status: 'started', threadId: thread?.threadId });
    const preferences = new SqliteLaunchPreferenceRepository(database.db);
    expect(await preferences.forContainer('discord', CHANNEL_ID)).toEqual(record?.choice);
    const archive = new SqliteMessageArchiveRepository(database.db);
    expect(await archive.search('prazdnom datume', 5)).toHaveLength(1);
  });

  it('fixes only the chosen repository of a project with several', async () => {
    const harness = await signedIn();
    const trackedFolders = ['api', 'web'].map((name) => ({ path: `/work/shop/${name}`, name }));
    harness.t3.state.local.projects = [
      fakeProject({ workspaceRoot: '/work/shop', repositoryIdentity: null, trackedFolders }),
    ];
    const bridge = await RunningBridge.start(harness);
    const picker = await bridge.pick(FIRST);
    const fix = await bridge.send(click(picker.customId('action'), ['fix']));
    expect(fix.button('Spustiť').disabled).toBe(true);

    const web = fix.value('folder', 'web');
    const chosen = await bridge.send(click(fix.customId('folder'), [web]));
    const start = click(chosen.customId('start'));
    await bridge.send(start);
    await bridge.result(start);

    expect(harness.t3.threads[0]?.workspaceStrategy).toEqual({
      type: 'worktree',
      repositories: [{ path: '/work/shop/web' }],
    });
  });

  it('offers a model outside the short list of T3 Code and keeps it as the default', async () => {
    const harness = await signedIn();
    harness.t3.state.local.providers = [
      fakeProvider({ unlistedModels: [{ id: 'model-old', label: 'Starší model' }] }),
    ];
    const first = await RunningBridge.start(harness);
    const picker = await first.pick(FIRST);
    const older = picker.value('model', 'Starší model');
    const chosen = await first.send(click(picker.customId('model'), [older]));
    await first.send(click(chosen.customId('set-default')));
    await first.stop();

    const second = await RunningBridge.start(harness);
    const next = await second.pick(SECOND);
    expect(next.selected('model')).toBe('Starší model (predvolený)');
    const start = click(next.customId('start'));
    await second.send(start);
    expect((await second.result(start)).text).toContain('Vlákno beží');
    expect(harness.t3.threads[0]).toMatchObject({ model: 'model-old' });
  });

  it('preselects the remembered choice after a restart', async () => {
    const harness = await signedIn();
    const first = await RunningBridge.start(harness);
    const picker = await first.pick(FIRST);
    const updated = await first.send(click(picker.customId('action'), ['propose']));
    const start = click(updated.customId('start-remember'));
    await first.send(start);
    await first.result(start);
    await first.stop();

    const second = await RunningBridge.start(harness);
    const next = await second.send(checkCommand(SECOND));
    expect(next.selected('action')).toBe('Navrhnúť opravu');
    expect(next.selected('project')).toBe('Ukážkový projekt');
  });

  it('finds a thread whose reply was lost instead of starting another', async () => {
    const harness = await signedIn();
    const bridge = await RunningBridge.start(harness);
    const picker = await bridge.pick(FIRST);
    harness.t3.failNext('t3_thread_launch', { type: 'drop-after-run' });
    const start = click(picker.customId('start'));
    await bridge.send(start);

    expect((await bridge.result(start)).text).toContain('Vlákno beží');
    expect(harness.t3.threads).toHaveLength(1);
  });

  it('lets a running launch finish before it stops', async () => {
    const harness = await signedIn();
    const bridge = await RunningBridge.start(harness);
    const picker = await bridge.pick(FIRST);
    harness.t3.failNext('t3_thread_launch', { type: 'delay', milliseconds: 300 });
    const start = click(picker.customId('start'));
    await bridge.send(start);

    expect(await bridge.stop('SIGINT')).toBe(0);
    expect(harness.discord.edits(start.token)).toHaveLength(1);
    expect((await bridge.result(start)).text).toContain('Vlákno beží');
  });

  it('writes no message text or secrets to the log', async () => {
    const harness = await signedIn();
    const bridge = await RunningBridge.start(harness);
    const picker = await bridge.pick(FIRST);
    const start = click(picker.customId('start'));
    await bridge.send(start);
    await bridge.result(start);
    await bridge.stop();

    const { stdout, stderr } = bridge.process;
    const tokens = [...harness.t3.state.sessions.keys(), BOT_TOKEN, start.token];
    for (const secret of [...tokens, 'Export padá', 'Ukážkový projekt', 'general']) {
      expect(stdout.text + stderr.text).not.toContain(secret);
    }
    const events = stdout.text
      .trimEnd()
      .split('\n')
      .map((line) => (JSON.parse(line) as { event: string }).event);
    expect(events).toEqual(
      expect.arrayContaining(['bridge-starting', 't3-session', 'launch-started', 'bridge-stopped']),
    );
  });

  it('keeps running without a T3 session and says how to continue', async () => {
    const harness = await CliHarness.start();
    const bridge = await RunningBridge.start(harness);
    const answer = await bridge.send(checkCommand(FIRST));
    expect(answer.text).not.toBe('');
    expect(bridge.process.stdout.text).toContain('"state":"missing"');
    expect(await bridge.stop()).toBe(0);
  });

  it('stops for good when Discord refuses the token', async () => {
    const harness = await signedIn();
    harness.discord.closeOnIdentify = 4004;
    const { exitCode, stdout } = harness.run(['start']);
    expect(await exitCode).toBe(78);
    expect(stdout.text).toContain('"reason":"invalid-token"');
  });

  it('stops while it is still trying to connect', async () => {
    const harness = await signedIn();
    harness.discord.override = () => ({ status: 503, body: {} });
    const { exitCode, signals, stdout } = harness.run(['start']);
    await vi.waitFor(() => {
      expect(stdout.text).toContain('"event":"bridge-starting"');
    });
    signals.emit('SIGTERM', 'SIGTERM');
    expect(await exitCode).toBe(0);
    expect(stdout.text).toContain('"event":"bridge-stopped"');
  });
});
