import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { systemTimers, type Timers } from '@relay/local-runtime';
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

const collapseRepeats = (entries: readonly string[]): string[] =>
  entries.filter((entry, index) => entry !== entries[index - 1]);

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
    { answerPlatform = true } = {},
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
      sockets: createSocketLink(() => undefined),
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
      const core = rawHost(() => openDatabase(path, { readonly: true }));
      await core.host.ready;

      core.app.post({
        type: 'invoke',
        id: 7,
        envelope: { channel: 'local.accounts.list', input: undefined },
      });
      core.app.post({ type: 'shutdown' });

      await vi.waitFor(() => {
        expect(core.types()).toEqual(['log', 'boot.failed', 'invoke.result', 'closed']);
      });
      expect(core.received[1]).toMatchObject({ error: { code: 'internal' } });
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

    const [log, ready] = core.received.slice(-2);
    expect(ready).toEqual({ type: 'ready' });
    expect(log).toMatchObject({ type: 'log', level: 'warn' });
    expect(log?.type === 'log' ? log.line : '').toContain(
      '"error":{"name":"ValidationError","message":"Malformed platform result"}',
    );
  });

  it('closes the core before the store', async () => {
    const order: string[] = [];
    const recording = { active: false };
    const timers: Timers = {
      after: (delayMs, callback) => {
        const handle = systemTimers.after(delayMs, callback);
        return {
          cancel: () => {
            if (recording.active) {
              order.push('core');
            }
            handle.cancel();
          },
        };
      },
    };
    const harness = startCoreHostHarness({
      timers,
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

    recording.active = true;
    await harness.connection.shutdown();
    await harness.host.close();

    expect(collapseRepeats(order)).toEqual(['core', 'store']);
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
