import { join } from 'node:path';
import { FixedClock } from '@relay/agent-launch/testing';
import Database from 'better-sqlite3';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { DiscordLogEvent } from '../src/discord';
import type { AcceptedLaunch } from '../src/discord/draft/launch-draft';
import { LaunchDetailsKeeper } from '../src/discord/launch/launch-details-keeper';
import {
  openBridgeDatabase,
  SqliteLaunchDetailsRepository,
  SqliteLaunchRecordRepository,
} from '../src/persistence';
import { launchDetails } from '../src/persistence/schema';
import { BridgeHarness, deferred } from './discord/support/bridge-harness';
import { checkCommand, click, discordMessage } from './discord/support/interactions';
import { startedLaunch } from './support/launch-records';
import { choice, container, sourceMessage } from './support/source-fixtures';
import { temporaryDirectory } from './support/temporary-directory';

const SINCE = new Date('2026-12-15T12:00:00.000Z');
const OLD = '2026-12-15T11:59:59.999Z';

const acceptedLaunch = (requestKey: string): AcceptedLaunch => ({
  request: { requestKey, container, choice, note: null, messages: [sourceMessage()] },
  projectTitle: 'P',
  modelLabel: 'M',
});

const open = async () => {
  const dataDir = await temporaryDirectory();
  const database = await openBridgeDatabase(dataDir);
  onTestFinished(() => {
    database.close();
  });
  const details = new SqliteLaunchDetailsRepository(database.db);
  const describe = (requestKey: string) =>
    details.save({ requestKey, excerpt: requestKey, projectTitle: 'P', modelLabel: 'M' });
  const kept = async (): Promise<string[]> =>
    (await database.db.select().from(launchDetails)).map(({ requestKey }) => requestKey).sort();
  return {
    dataDir,
    details,
    describe,
    kept,
    records: new SqliteLaunchRecordRepository(database.db),
  };
};

describe('cleaning the descriptions of launches', () => {
  it('drops old and orphaned ones and keeps the launch that is just starting', async () => {
    const { describe: save, details, kept, records } = await open();
    await records.save(startedLaunch('shown'));
    await records.save(startedLaunch('old', { createdAt: OLD }));
    for (const key of ['shown', 'old', 'orphan', 'starting']) {
      await save(key);
    }

    await details.prune({ since: SINCE, launching: () => ['starting'] });
    expect(await kept()).toEqual(['shown', 'starting']);

    await details.prune({ since: SINCE, launching: () => [] });
    expect(await kept()).toEqual(['shown']);
  });

  it('runs at the start of the service and again while it runs', async () => {
    const { describe: save, details, kept, records } = await open();
    await records.save(startedLaunch('shown', { createdAt: '2026-12-15T12:00:01.000Z' }));
    await save('shown');
    await save('orphan');
    const harness = new BridgeHarness();
    onTestFinished(() => harness.stop());

    await harness.start({ details, pruneEveryMs: 5 });
    expect(await kept()).toEqual(['shown']);

    harness.clock.advance(2_000);
    await vi.waitFor(async () => {
      expect(await kept()).toEqual([]);
    });
  });

  it('keeps the text during a launch and drops it when no launch was recorded', async () => {
    const { describe: save, details, kept } = await open();
    const harness = new BridgeHarness();
    onTestFinished(() => harness.stop());
    const gate = deferred();
    harness.launcher.gate = gate.promise;
    await harness.usedBefore();
    await harness.start({ details, pruneEveryMs: 5 });

    const picker = await harness.send(checkCommand(discordMessage('71', 'Export padá')));
    await harness.send(click(picker.button('Spustiť').custom_id ?? ''));
    await vi.waitFor(async () => {
      expect(await kept()).toHaveLength(1);
    });
    const [starting] = await kept();
    await save('orphan');
    await vi.waitFor(async () => {
      expect(await kept()).toEqual([starting]);
    });

    gate.resolve();
    await vi.waitFor(async () => {
      expect(await kept()).toEqual([]);
    });
  });

  it('keeps the text of a launch that began while the cleaning waited for the database', async () => {
    const { dataDir, describe: save, details, kept } = await open();
    await save('orphan');
    const other = new Database(join(dataDir, 'agent-bridge.sqlite'));
    onTestFinished(() => {
      other.close();
    });
    const log: DiscordLogEvent[] = [];
    const keeper = new LaunchDetailsKeeper({
      details,
      clock: new FixedClock('2026-12-29T12:00:00.000Z'),
      log: { write: (event) => log.push(event) },
    });
    onTestFinished(() => {
      keeper.stop();
    });

    other.exec('BEGIN IMMEDIATE');
    const cleaned = keeper.start();
    other.exec('ROLLBACK');
    await keeper.describe(acceptedLaunch('starting'));
    expect(await kept()).toEqual(['orphan', 'starting']);
    await cleaned;

    expect(await kept()).toEqual(['starting']);
    expect(log).toEqual([]);
  });
});
