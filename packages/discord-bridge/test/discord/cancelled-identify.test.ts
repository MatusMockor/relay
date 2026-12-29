import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import Database from 'better-sqlite3';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { DiscordBridge } from '../../src/discord';
import { SqliteIdentifyWindowRepository, openBridgeDatabase } from '../../src/persistence';
import { temporaryDirectory } from '../support/temporary-directory';
import { BridgeHarness, deferred } from './support/bridge-harness';
import { APPLICATION_ID } from './support/interactions';
import { ObservedIdentifyWindows } from './support/observed-identify-windows';

const GOING_AWAY = 1001;
const LONGER_THAN_EVERY_RETRY_MS = 3_500;
const WAIT = { timeout: 5_000 };
const TEST_TIMEOUT_MS = 20_000;

class LockedCount {
  private constructor(
    readonly harness: BridgeHarness,
    readonly windows: ObservedIdentifyWindows,
    readonly bridge: DiscordBridge,
    readonly starting: Promise<void>,
    readonly unlock: () => void,
  ) {}

  static async of(used: number): Promise<LockedCount> {
    const dataDir = await temporaryDirectory();
    const database = await openBridgeDatabase(dataDir);
    const other = new Database(join(dataDir, 'agent-bridge.sqlite'));
    const harness = new BridgeHarness();
    onTestFinished(async () => {
      await harness.stop();
      other.close();
      database.close();
    });
    const stored = new SqliteIdentifyWindowRepository(database.db);
    const startedAtMs = harness.clock.now().getTime() - 1_000;
    await stored.save(APPLICATION_ID, { startedAtMs, used }, new AbortController().signal);
    other.exec('BEGIN IMMEDIATE');

    const windows = new ObservedIdentifyWindows(stored);
    await harness.discord.listen();
    const bridge = harness.bridge({ identifyWindows: windows });
    const starting = bridge.start();
    await vi.waitFor(() => {
      expect(windows.attempts).toBe(1);
    }, WAIT);
    return new LockedCount(harness, windows, bridge, starting, () => other.exec('ROLLBACK'));
  }

  async used(): Promise<number | undefined> {
    return (await this.windows.find(APPLICATION_ID))?.used;
  }

  async loseConnection(): Promise<void> {
    this.harness.discord.dropEveryConnection(GOING_AWAY);
    await vi.waitFor(() => {
      expect(this.harness.log).toContainEqual({ event: 'gateway-closed', code: GOING_AWAY });
    }, WAIT);
  }

  async connected(): Promise<void> {
    await vi.waitFor(() => {
      expect(this.harness.log).toContainEqual({ event: 'gateway-ready' });
    }, WAIT);
    await this.starting;
  }
}

describe('a new session cancelled while its count waits for a locked database', () => {
  it(
    'is not counted when the connection closes',
    async () => {
      const count = await LockedCount.of(10);

      await count.loseConnection();
      count.unlock();
      await count.connected();

      expect(count.harness.discord.identifies).toBe(1);
      expect(await count.used()).toBe(11);
      expect(count.harness.log.map(({ event }) => event)).not.toContain('persistence-failed');
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'does not use up the last allowed session of the day',
    async () => {
      const count = await LockedCount.of(899);

      await count.loseConnection();
      count.unlock();
      await count.connected();

      expect(count.harness.discord.identifies).toBe(1);
      expect(await count.used()).toBe(900);
      expect(count.harness.log.map(({ event }) => event)).not.toContain('gateway-identify-wait');
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'is not counted when the service stops',
    async () => {
      const count = await LockedCount.of(899);

      const stopping = count.bridge.stop();
      count.unlock();
      await sleep(LONGER_THAN_EVERY_RETRY_MS);

      expect(await count.used()).toBe(899);
      expect(count.harness.discord.identifies).toBe(0);
      await Promise.all([stopping, count.starting]);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'stays counted when it was cancelled only after the count was saved',
    async () => {
      const count = await LockedCount.of(10);
      const afterSave = deferred();
      count.windows.afterSave = afterSave.promise;

      count.unlock();
      await vi.waitFor(() => {
        expect(count.windows.saved).toBe(1);
      }, WAIT);
      await count.loseConnection();
      afterSave.resolve();
      await count.connected();

      expect(count.harness.discord.identifies).toBe(1);
      expect(await count.used()).toBe(12);
    },
    TEST_TIMEOUT_MS,
  );
});
