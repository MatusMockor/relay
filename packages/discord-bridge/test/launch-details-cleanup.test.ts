import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  openBridgeDatabase,
  SqliteLaunchDetailsRepository,
  SqliteLaunchRecordRepository,
} from '../src/persistence';
import { launchDetails } from '../src/persistence/schema';
import { BridgeHarness, deferred } from './discord/support/bridge-harness';
import { checkCommand, click, discordMessage } from './discord/support/interactions';
import { startedLaunch } from './support/launch-records';
import { temporaryDirectory } from './support/temporary-directory';

const SINCE = new Date('2026-12-15T12:00:00.000Z');
const OLD = '2026-12-15T11:59:59.999Z';

const open = async () => {
  const database = await openBridgeDatabase(await temporaryDirectory());
  onTestFinished(() => {
    database.close();
  });
  const details = new SqliteLaunchDetailsRepository(database.db);
  const describe = (requestKey: string) =>
    details.save({ requestKey, excerpt: requestKey, projectTitle: 'P', modelLabel: 'M' });
  const kept = async (): Promise<string[]> =>
    (await database.db.select().from(launchDetails)).map(({ requestKey }) => requestKey).sort();
  return {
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

    await details.prune({ since: SINCE, keep: ['starting'] });
    expect(await kept()).toEqual(['shown', 'starting']);

    await details.prune({ since: SINCE, keep: [] });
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
    const { details, kept } = await open();
    const prune = vi.spyOn(details, 'prune');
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
    const before = prune.mock.calls.length;
    await vi.waitFor(() => {
      expect(prune.mock.calls.length).toBeGreaterThan(before + 2);
    });
    expect(await kept()).toHaveLength(1);

    gate.resolve();
    await vi.waitFor(async () => {
      expect(await kept()).toEqual([]);
    });
  });
});
