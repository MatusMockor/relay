import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { T3SignIn } from '@relay/agent-launch';
import { FakeT3Server, MemoryT3SessionStore } from '@relay/agent-launch/testing';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { acquireInstanceLock } from '../../src/instance/instance-lock';
import { openBridgeDatabase, SqliteIdentifyWindowRepository } from '../../src/persistence';
import { systemClock } from '../../src/runtime/system-clock';
import { decodeServiceReport, encodeServiceCommand } from '../../src/service';
import { APPLICATION_ID } from '../support';
import { checkCommand, discordMessage } from '../discord/support/interactions';
import { exitOf, SERVICE_TOKEN, ServiceBench } from './support/service-process';

const reportsOf = (bench: ServiceBench) =>
  bench.output.text.split('\n').flatMap((line) => decodeServiceReport(line) ?? []);

describe('the service as a child process', () => {
  it('starts from its input and stops when its parent closes it', async () => {
    const bench = await ServiceBench.start();
    const child = bench.run();
    await bench.ready();
    child.stdin?.end();

    expect(await exitOf(child)).toEqual([0, null]);
    expect(reportsOf(bench)).toContainEqual({ event: 'bridge-stopping', reason: 'parent-gone' });
    expect(reportsOf(bench).at(-1)).toEqual({ event: 'bridge-stopped' });
  });

  it.each(['SIGTERM', 'SIGINT'] as const)('stops cleanly after %s', async (signal) => {
    const bench = await ServiceBench.start();
    const child = bench.run();
    await bench.ready();
    child.kill(signal);

    expect(await exitOf(child)).toEqual([0, null]);
  });

  it('ends without contacting Discord when its parent is gone before the start', async () => {
    const bench = await ServiceBench.start();
    const early = bench.spawn();
    early.stdin?.end();
    const sameTime = bench.spawn();
    sameTime.stdin?.end(
      encodeServiceCommand({ type: 'start', settings: bench.settings(), t3Session: null }),
    );

    expect(await Promise.all([exitOf(early), exitOf(sameTime)])).toEqual([
      [0, null],
      [0, null],
    ]);
    expect(bench.discord.requests).toEqual([]);
  });

  it.runIf(process.platform === 'linux')(
    'keeps the token out of its arguments, environment and output',
    async () => {
      const bench = await ServiceBench.start();
      const child = bench.run();
      await bench.ready();
      const [args, env] = await Promise.all(
        ['cmdline', 'environ'].map((name) =>
          readFile(`/proc/${String(child.pid)}/${name}`, 'utf8'),
        ),
      );
      child.stdin?.end();
      await exitOf(child);

      expect(args).toContain('service/main.ts');
      expect(args).not.toContain(SERVICE_TOKEN);
      expect(env).not.toContain(SERVICE_TOKEN);
      expect(bench.output.text).not.toContain(SERVICE_TOKEN);
      expect(bench.discord.requests[0]?.authorization).toBe(`Bot ${SERVICE_TOKEN}`);
    },
  );

  it('refuses a second instance over the same shared directory in Slovak', async () => {
    const bench = await ServiceBench.start();
    const first = bench.run();
    await bench.ready();
    const second = bench.run(bench.settings({ dataDir: join(bench.root, 'other') }));

    expect(await exitOf(second)).toEqual([78, null]);
    expect(reportsOf(bench)).toContainEqual({
      event: 'service-failed',
      reason: 'already-running',
      message: expect.stringContaining('Služba už beží') as string,
    });
    expect(bench.discord.identifies).toBe(1);
    first.stdin?.end();
    await exitOf(first);
  });

  it('leaves a free lock and the counted sessions after a crash', async () => {
    const bench = await ServiceBench.start();
    const crashed = bench.run();
    await bench.ready();
    crashed.kill('SIGKILL');
    await exitOf(crashed);

    const next = bench.run(bench.settings({ dataDir: join(bench.root, 'other') }));
    await bench.ready(2);
    next.stdin?.end();
    await exitOf(next);

    const counts = await readFile(join(bench.sharedDir, 'discord-connections.json'), 'utf8');
    expect(JSON.parse(counts)).toMatchObject({ '100000000000000001': { used: 2 } });
    (await acquireInstanceLock([bench.sharedDir])).release();
  });

  it('goes on from the count of a terminal service that has no shared file yet', async () => {
    const bench = await ServiceBench.start();
    const terminal = await openBridgeDatabase(bench.sharedDir);
    await new SqliteIdentifyWindowRepository(terminal.db).save(
      APPLICATION_ID,
      { startedAtMs: Date.now() - 60_000, used: 7 },
      new AbortController().signal,
    );
    terminal.close();
    const child = bench.run();
    await bench.ready();
    child.stdin?.end();
    await exitOf(child);

    const counts = await readFile(join(bench.sharedDir, 'discord-connections.json'), 'utf8');
    expect(JSON.parse(counts)).toMatchObject({ [APPLICATION_ID]: { used: 8 } });
  });

  it('is refused while another service holds one of the other folders', async () => {
    const bench = await ServiceBench.start();
    const taken = join(bench.root, 'taken');
    const lock = await acquireInstanceLock([taken]);
    onTestFinished(() => {
      lock.release();
    });

    expect(await exitOf(bench.run(bench.settings({ lockedDirs: [taken] })))).toEqual([78, null]);
    expect(bench.discord.identifies).toBe(0);
  });

  it('reports a refused token and does not ask to be restarted', async () => {
    const bench = await ServiceBench.start();
    bench.discord.closeOnIdentify = 4004;
    const child = bench.run();

    expect(await exitOf(child)).toEqual([78, null]);
    expect(reportsOf(bench)).toContainEqual({ event: 'gateway-fatal', reason: 'invalid-token' });
  });

  it('uses a session of T3 Code received while it runs', async () => {
    const bench = await ServiceBench.start();
    const t3 = await FakeT3Server.start();
    onTestFinished(() => t3.stop());
    t3.addPairingCode('FAKE-PAIRING-CODE');
    const store = new MemoryT3SessionStore();
    const t3Session = await new T3SignIn({ mcpUrl: t3.mcpUrl, store, clock: systemClock }).signIn({
      pairingCode: 'FAKE-PAIRING-CODE',
      access: 'approval-required',
      clientName: 'test',
    });
    const child = bench.run(bench.settings({ t3McpUrl: t3.mcpUrl }));
    await bench.ready();
    expect(reportsOf(bench)).toContainEqual({ event: 't3-session', state: 'missing' });
    const callsBefore = t3.state.calls.length;

    child.stdin?.write('not a command\n');
    child.stdin?.write(encodeServiceCommand({ type: 't3-session', t3Session }));
    bench.discord.sendInteraction(checkCommand(discordMessage('900', 'Export padá.')).payload);
    await vi.waitFor(() => {
      expect(t3.state.calls.length).toBeGreaterThan(callsBefore);
    });
    child.stdin?.end();

    expect(await exitOf(child)).toEqual([0, null]);
    expect(bench.output.text).not.toContain(t3Session.accessToken);
  });

  it('sends the owner to the settings of Relay when the sign-in is missing', async () => {
    const bench = await ServiceBench.start();
    const child = bench.run();
    await bench.ready();
    const command = checkCommand(discordMessage('901', 'Export padá.'));
    bench.discord.sendInteraction(command.payload);
    await vi.waitFor(() => {
      expect(JSON.stringify(bench.discord.requests)).toContain('Prihlásenie do T3 Code chýba');
    });
    child.stdin?.end();
    await exitOf(child);

    expect(JSON.stringify(bench.discord.requests)).toContain('Spúšťanie z Discordu');
    expect(JSON.stringify(bench.discord.requests)).not.toContain('bin/agent-bridge');
  });
});
