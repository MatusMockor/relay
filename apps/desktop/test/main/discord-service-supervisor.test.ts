import { readFile } from 'node:fs/promises';
import { APPLICATION_ID, type FakeDiscord, OWNER_ID } from '@relay/discord-bridge/testing';
import { systemClock, systemTimers } from '@relay/local-runtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_RESTART_POLICY } from '../../src/main/discord-launch/process/restart-policy';
import { NodeServiceSpawner } from '../../src/main/discord-launch/process/service-process';
import {
  ServiceSupervisor,
  type StartCommand,
} from '../../src/main/discord-launch/process/service-supervisor';
import { afterReport, connecting, OFF } from '../../src/main/discord-launch/process/service-status';
import {
  DISCORD_MIGRATIONS,
  DISCORD_TOKEN,
  isAlive,
  nodeServiceCommand,
  SERVICE_ENTRY,
  startFakeDiscord,
} from './support/discord-service';
import { createTestLogger, type MemoryLogSink } from './support/memory-log-sink';
import { createTempDir, type TempDir } from './support/temp-dir';

const POLICY = { ...DEFAULT_RESTART_POLICY, initialMs: 20, takenRetryMs: 100 };
const WITHIN = { timeout: 15_000, interval: 20 };
const GRACE_MS = 10_000;

let dir: TempDir;
let discord: FakeDiscord;
let logs: MemoryLogSink;
let opened: ServiceSupervisor[];

const supervisor = (
  env: Record<string, string> = {},
  commandLine = nodeServiceCommand(),
): ServiceSupervisor => {
  const { logger, sink } = createTestLogger();
  logs = sink;
  const created = new ServiceSupervisor({
    spawner: new NodeServiceSpawner({
      commandLine,
      env: { ...process.env, ...env },
      timers: systemTimers,
    }),
    timers: systemTimers,
    clock: systemClock,
    logger,
    policy: POLICY,
  });
  opened.push(created);
  return created;
};

const command = (dataDir = 'own'): StartCommand => ({
  type: 'start',
  settings: {
    applicationId: APPLICATION_ID,
    ownerId: OWNER_ID,
    botToken: DISCORD_TOKEN,
    t3McpUrl: 'http://127.0.0.1:1/mcp',
    dataDir: dir.file(dataDir),
    sharedDir: dir.file('shared'),
    lockedDirs: [],
    migrationsFolder: DISCORD_MIGRATIONS,
    replyStyle: null,
    discordApiUrl: discord.apiUrl,
  },
  t3Session: null,
});

const reach = (target: ServiceSupervisor, phase: string) =>
  vi.waitFor(() => {
    expect(target.status.phase).toBe(phase);
  }, WITHIN);

const pidOf = (target: ServiceSupervisor): number => {
  expect(target.pid).not.toBeNull();
  return target.pid ?? 0;
};

beforeEach(async () => {
  dir = await createTempDir();
  discord = await startFakeDiscord();
  opened = [];
});

afterEach(async () => {
  await Promise.all(opened.map((each) => each.close(0)));
  await discord.close();
  await dir.remove();
});

describe('the state of a service that connects', () => {
  const at = (time: string) => new Date(`2026-12-29T10:00:${time}.000Z`);
  const closed = { event: 'gateway-closed', code: 1006 } as const;

  it('remembers the beginning until it connects', () => {
    const started = connecting(OFF, at('00'));
    const retried = afterReport(started, closed, at('20'));
    const ready = afterReport(retried, { event: 'gateway-ready' }, at('30'));

    expect(retried.connectingSince).toBe(at('00').toISOString());
    expect(ready.connectingSince).toBeNull();
    expect(afterReport(ready, closed, at('40')).connectingSince).toBe(at('40').toISOString());
  });
});

describe('the supervised Discord service', () => {
  it('starts, runs and leaves no process after a stop', async () => {
    const service = supervisor();
    await service.start(command(), GRACE_MS);
    expect(service.status.phase).toBe('connecting');
    await reach(service, 'running');
    const pid = pidOf(service);

    await service.stop(GRACE_MS);

    expect(service.status).toMatchObject({ phase: 'off', lastProblem: null });
    expect(isAlive(pid)).toBe(false);
  });

  it('restarts after a crash and keeps the last problem', async () => {
    const service = supervisor();
    await service.start(command(), GRACE_MS);
    await reach(service, 'running');
    const first = pidOf(service);
    process.kill(first, 'SIGKILL');

    await vi.waitFor(() => {
      expect(service.pid).not.toBe(first);
      expect(service.status.phase).toBe('running');
    }, WITHIN);

    expect(service.status.lastProblem?.message).toBe('Služba nečakane skončila.');
    expect(discord.identifies).toBe(2);
  });

  it('kills a service that does not stop in time and starts nothing after the close', async () => {
    const service = supervisor();
    await service.start(command(), GRACE_MS);
    await reach(service, 'running');
    const pid = pidOf(service);
    process.kill(pid, 'SIGSTOP');

    const restart = service.start(command(), GRACE_MS * 6);
    await service.close(200);
    await restart;

    expect(isAlive(pid)).toBe(false);
    expect(service.pid).toBeNull();
  });

  it('starts nothing when a stop comes while a start waits for the old process', async () => {
    const service = supervisor();
    await service.start(command(), GRACE_MS);
    await reach(service, 'running');
    const pid = pidOf(service);
    process.kill(pid, 'SIGSTOP');

    const restart = service.start(command(), GRACE_MS);
    const stop = service.stop(GRACE_MS);
    process.kill(pid, 'SIGCONT');
    await Promise.all([restart, stop]);

    expect(service.pid).toBeNull();
    expect(service.status.phase).toBe('off');
    expect(discord.identifies).toBe(1);
  });

  it('refuses a second instance, then takes over once the first one ends', async () => {
    const first = supervisor();
    await first.start(command(), GRACE_MS);
    await reach(first, 'running');
    const second = supervisor();
    await second.start(command('other'), GRACE_MS);
    await reach(second, 'failed');

    expect(second.status.lastProblem?.message).toContain('Služba už beží');
    expect(second.status.retryAt).not.toBeNull();
    expect(discord.identifies).toBe(1);

    await first.stop(GRACE_MS);
    await reach(second, 'running');
  });

  it('does not restart after a refused token', async () => {
    discord.closeOnIdentify = 4004;
    const service = supervisor();
    await service.start(command(), GRACE_MS);
    await reach(service, 'failed');

    expect(service.status).toMatchObject({
      retryAt: null,
      lastProblem: { message: 'Discord token odmietol. Vlož nový token bota.' },
    });
    expect(service.pid).toBeNull();
  });

  it('does not restart a service that refused to run without saying why', async () => {
    const refusing = { ...nodeServiceCommand(), args: ['-e', 'process.exit(78)'] };
    const service = supervisor({}, refusing);
    await service.start(command(), GRACE_MS);
    await reach(service, 'failed');

    expect(service.status).toMatchObject({
      retryAt: null,
      lastProblem: { message: 'Služba nečakane skončila.' },
    });
  });

  it('shows until when it waits for the daily limit', async () => {
    discord.startLimit = { ...discord.startLimit, remaining: 1, reset_after: 3_600_000 };
    const service = supervisor();
    await service.start(command(), GRACE_MS);
    await reach(service, 'waiting-limit');

    expect(Date.parse(service.status.waitsUntil ?? '')).toBeGreaterThan(Date.now());
    expect(discord.identifies).toBe(0);
  });

  it.runIf(process.platform === 'linux')(
    'keeps the token out of arguments, environment and logs',
    async () => {
      const service = supervisor({ DISCORD_BOT_TOKEN: DISCORD_TOKEN, AGENT_BRIDGE_DATA_DIR: '/x' });
      await service.start(command(), GRACE_MS);
      await reach(service, 'running');
      const read = (name: string) => readFile(`/proc/${String(pidOf(service))}/${name}`, 'utf8');
      const [args, env] = [await read('cmdline'), await read('environ')];
      await service.stop(GRACE_MS);

      expect(args).toContain(SERVICE_ENTRY);
      expect(args + env).not.toContain(DISCORD_TOKEN);
      expect(env).not.toContain('AGENT_BRIDGE_');
      expect(logs.records.length).toBeGreaterThan(0);
      expect(JSON.stringify(logs.records)).not.toContain(DISCORD_TOKEN);
    },
  );
});
