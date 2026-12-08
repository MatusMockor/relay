import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalCore, type LocalCoreInput, type Timers } from '@relay/local-runtime';
import { ManualTime } from '@relay/local-runtime/testing';
import { createSocketLink } from '@relay/react-native-node/sockets';
import { openDatabase } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInProcessChannelPair } from '../src/channel/in-process-channel';
import { startCoreHost } from '../src/core/start-core-host';
import { type FromCore, FromCoreSchema } from '../src/protocol/from-core';
import { CoreBootError } from '../src/rn/core-boot-error';
import {
  openMemoryDatabase,
  plainSnippet,
  startCoreHostHarness,
} from './support/core-host-harness';

describe('core host boot and shutdown', () => {
  const cleanups: (() => Promise<void> | void)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const notSqliteFile = async (): Promise<string> => {
    const directory = await mkdtemp(join(tmpdir(), 'relay-core-boot-'));
    cleanups.push(() => rm(directory, { recursive: true, force: true }));
    const path = join(directory, 'relay.sqlite');
    await writeFile(path, 'this is not a SQLite database file, just plain text'.repeat(40));
    return path;
  };

  const rawHost = (
    openDatabaseFor: Parameters<typeof startCoreHost>[0]['openDatabase'],
    { answerPlatform = true, timers }: { answerPlatform?: boolean; timers?: Timers } = {},
  ) => {
    const pair = createInProcessChannelPair<FromCore, unknown>({ clone: structuredClone });
    const received: FromCore[] = [];
    pair.app.onMessage((raw) => {
      const parsed = FromCoreSchema.safeParse(raw);
      expect(parsed.success).toBe(true);
      if (!parsed.success) {
        return;
      }
      received.push(parsed.data);
      if (answerPlatform && parsed.data.type === 'platform.call') {
        pair.app.post({
          type: 'platform.result',
          id: parsed.data.id,
          result: { ok: true, value: null },
        });
      }
    });
    const host = startCoreHost({
      channel: pair.core,
      openDatabase: openDatabaseFor,
      snippetBuilder: plainSnippet,
      sockets: createSocketLink(() => true),
      ...(timers === undefined ? {} : { timers }),
    });
    cleanups.push(() => host.close());
    const types = () => received.map((message) => message.type);
    return { app: pair.app, host, received, types };
  };

  describe('when the boot fails', () => {
    const rejections: unknown[] = [];
    const record = (reason: unknown) => rejections.push(reason);

    beforeEach(() => {
      rejections.splice(0);
      process.on('unhandledRejection', record);
    });

    afterEach(() => {
      process.off('unhandledRejection', record);
    });

    it('reports boot.failed instead of throwing when migration fails', async () => {
      const path = await notSqliteFile();
      const harness = startCoreHostHarness({
        openDatabase: () => openDatabase(path, { transactionScope: 'explicit', readonly: true }),
      });
      cleanups.push(() => harness.close());

      await expect(harness.connection.ready).rejects.toBeInstanceOf(CoreBootError);
      const result = await harness.connection.bridge.invoke('local.accounts.list');
      await harness.host.ready;
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(result).toMatchObject({ ok: false, error: { code: 'internal' } });
      expect(rejections).toEqual([]);
    });

    it('answers requests with internal and confirms the shutdown after boot.failed', async () => {
      const path = await notSqliteFile();
      const core = rawHost(() =>
        openDatabase(path, { transactionScope: 'explicit', readonly: true }),
      );
      await core.host.ready;

      core.app.post({
        type: 'invoke',
        id: 7,
        envelope: { channel: 'local.accounts.list', input: undefined },
      });
      core.app.post({ type: 'shutdown' });

      await vi.waitFor(() => {
        expect(core.types()).toEqual(['boot.failed', 'log', 'invoke.result', 'closed']);
      });
      expect(core.received[0]).toMatchObject({ error: { code: 'internal' } });
      expect(core.received[2]).toMatchObject({ id: 7, result: { ok: false } });
      expect(rejections).toEqual([]);
    });
  });

  it('settles a platform call whose result is malformed with a validation error', async () => {
    const core = rawHost(openMemoryDatabase, { answerPlatform: false });
    await vi.waitFor(() => {
      expect(core.types()).toContain('platform.call');
    });
    const call = core.received.find((message) => message.type === 'platform.call');

    core.app.post({ type: 'platform.result', id: call?.type === 'platform.call' ? call.id : -1 });

    await core.host.ready;

    const malformed = '"error":{"name":"ValidationError","message":"Malformed platform result"}';
    const levels = core.received.flatMap((message) =>
      message.type === 'log' && message.line.includes(malformed) ? [message.level] : [],
    );
    expect(core.received.at(-1)).toEqual({ type: 'ready' });
    expect(levels.length).toBeGreaterThan(0);
    expect(levels.every((level) => level === 'warn' || level === 'error')).toBe(true);
  });

  it('rejects a platform call that gets no answer within the deadline', async () => {
    const time = new ManualTime();
    const core = rawHost(openMemoryDatabase, { answerPlatform: false, timers: time });
    await vi.waitFor(() => {
      expect(core.types()).toContain('platform.call');
    });
    const call = core.received.find((message) => message.type === 'platform.call');

    await time.advance(14_999);
    const beforeDeadline = core.types();
    await time.advance(1);
    await core.host.ready;

    expect(beforeDeadline).not.toContain('ready');
    expect(core.received).toContainEqual({
      type: 'log',
      level: 'warn',
      line: `A platform call timed out {"call":"${call?.type === 'platform.call' ? call.call.type : ''}","timeoutMs":15000}`,
    });
    expect(core.types().at(-1)).toBe('ready');
  });

  it('closes the core before the store', async () => {
    const order: string[] = [];
    const harness = startCoreHostHarness({
      createCore: (input) => {
        const core = createLocalCore(input);
        return {
          ...core,
          close: async () => {
            await core.close();
            order.push('core');
          },
        };
      },
      openDatabase: (onStall) => {
        const database = openMemoryDatabase(onStall);
        return {
          ...database,
          close: () => {
            order.push('store');
            database.close();
          },
        };
      },
    });
    await harness.connection.ready;

    await harness.connection.shutdown();
    await harness.host.close();

    expect(order).toEqual(['core', 'store']);
  });

  it('passes the history cadence to the core', async () => {
    const inputs: LocalCoreInput[] = [];
    const harness = startCoreHostHarness({
      historyCadence: { startDelayMs: 3_600_000 },
      createCore: (input) => {
        inputs.push(input);
        return createLocalCore(input);
      },
    });
    await harness.connection.ready;
    await harness.close();

    expect(inputs.map((input) => input.historyCadence)).toEqual([{ startDelayMs: 3_600_000 }]);
  });

  it('ignores a second shutdown', async () => {
    const core = rawHost(openMemoryDatabase);
    await core.host.ready;

    core.app.post({ type: 'shutdown' });
    core.app.post({ type: 'shutdown' });
    const first = core.host.close();
    const second = core.host.close();
    await first;
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(second).toBe(first);
    expect(core.types().filter((type) => type === 'closed')).toEqual(['closed']);
  });
});
