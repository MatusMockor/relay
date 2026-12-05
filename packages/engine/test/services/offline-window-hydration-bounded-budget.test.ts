import type { Message } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { deliverMail, present } from '../support/fixtures';
import { storedMessages } from '../support/history';
import {
  backfillAll,
  cutoffOf,
  hasLocalBody,
  isRemote,
  type OfflineSetup,
  setupOffline,
} from '../support/offline-window';
import { USER_ID } from '../support/test-engine';

const MAX_BYTES = 400;
const SLICE_BYTES = 1_500;

const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

const readsWithinSlice = (received: readonly number[]): boolean =>
  received.every((_, index) => {
    const before = sum(received.slice(0, index));
    return before === 0 || before + MAX_BYTES < SLICE_BYTES;
  });

const oversized = (count: number) => (server: Parameters<typeof deliverMail>[0]) => {
  Array.from({ length: count }, (_, index) => index).forEach((index) => {
    deliverMail(server, 'Archive', {
      id: `big-${String(index)}`,
      date: `2026-06-1${String(index)}T08:00:00.000Z`,
      body: 'x'.repeat(MAX_BYTES * 2),
    });
  });
};

const setupBudget = (seed: (server: Parameters<typeof deliverMail>[0]) => void = () => undefined) =>
  setupOffline('3m', { hydrateBytes: SLICE_BYTES }, {}, seed, { remoteReadMaxBytes: MAX_BYTES });

const firstSlice = async (setup: OfflineSetup) => {
  await backfillAll(setup);
  setup.seeded.server.bodyTextReceipts.length = 0;
  setup.seeded.server.fetchedBodyTexts.length = 0;
  setup.window.set('1y');
  const report = await setup.engine.services.sync.backfillHistory(USER_ID, setup.seeded.account.id);
  return { report, received: setup.seeded.server.bodyTextReceipts.map(({ bytes }) => bytes) };
};

const remoteInWindow = (setup: OfflineSetup): Message[] =>
  storedMessages(setup.engine).filter(
    (message) => isRemote(message) && Date.parse(message.date) >= cutoffOf('1y'),
  );

describe('bounded offline hydration budget', () => {
  it('checks the slice budget before each bounded read and defers what cannot fit', async () => {
    const setup = await setupBudget();

    const { report, received } = await firstSlice(setup);

    expect(received.length).toBeGreaterThan(1);
    expect(readsWithinSlice(received)).toBe(true);
    expect(sum(received) + MAX_BYTES).toBeGreaterThanOrEqual(SLICE_BYTES);
    expect(report).toMatchObject({ skipped: false, more: true });
    expect(remoteInWindow(setup).length).toBeGreaterThan(0);
  });

  it('charges the bytes received for a too large read against the slice', async () => {
    const setup = await setupBudget(oversized(4));

    const { received } = await firstSlice(setup);

    expect(received.filter((bytes) => bytes > MAX_BYTES).length).toBeGreaterThan(0);
    expect(readsWithinSlice(received)).toBe(true);
  });

  it('never stores a body whose Message-ID belongs to another message', async () => {
    const setup = await setupBudget();
    await backfillAll(setup);
    const { seeded } = setup;
    const archive = seeded.server.mailbox('Archive');
    const target = present(remoteInWindow(setup)[0]);
    const foreign = present(
      [...archive.messages.values()].find((record) => record.uid !== target.uid),
    );
    archive.messages.set(target.uid, { ...foreign, uid: target.uid });

    setup.window.set('1y');
    await backfillAll(setup);

    const kept = present(setup.engine.db.tables.messages.get(target.id));
    expect(seeded.server.fetchedBodyTexts.map(({ uid }) => uid)).toContain(target.uid);
    expect(isRemote(kept)).toBe(true);
    expect(kept.textBody).toBeNull();
  });

  it('pauses hydration when the UIDVALIDITY changes before a bounded read', async () => {
    const setup = await setupBudget();
    await backfillAll(setup);
    const { engine, seeded } = setup;
    const remote = remoteInWindow(setup).length;
    seeded.server.fetchedBodyTexts.length = 0;
    seeded.server.beforeBodyText = () => {
      seeded.server.mailbox('Archive').uidValidity += 1;
      seeded.server.beforeBodyText = null;
    };

    setup.window.set('1y');
    const report = await engine.services.sync.backfillHistory(USER_ID, seeded.account.id);

    expect(seeded.server.fetchedBodyTexts).toHaveLength(1);
    expect(report).toMatchObject({ hydrated: 0, more: false });
    expect(remoteInWindow(setup).filter(hasLocalBody)).toEqual([]);
    expect(remoteInWindow(setup)).toHaveLength(remote);
    expect(
      engine.logger.entries.some((entry) => entry.message === 'Offline body hydration paused'),
    ).toBe(true);
  });
});
