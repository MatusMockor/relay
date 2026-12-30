import { readFile } from 'node:fs/promises';
import { FakeT3Server } from '@relay/agent-launch/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LaunchRecordsSchema } from '../../src/main/launcher/persistence/json-launch-records';
import { choiceOf, LauncherHarness, mailSource } from './support/launcher-harness';
import { createTempDir, type TempDir } from './support/temp-dir';

const LAUNCH = 't3_thread_launch';

let dir: TempDir;
let t3: FakeT3Server;
let harness: LauncherHarness;

beforeEach(async () => {
  dir = await createTempDir();
  t3 = await FakeT3Server.start();
  harness = new LauncherHarness(dir, t3);
  await harness.enable();
  await harness.signIn();
});

afterEach(async () => {
  await t3.stop();
  await dir.remove();
});

describe('launch of a message that was launched before', () => {
  it('returns the thread of the same message instead of a second one, also after a restart', async () => {
    const first = await harness.launch(await harness.open());
    harness.restart();
    const reopened = await harness.open();

    const earlier = await harness.call('local.launcher.reconcile', { draftId: reopened.draftId });
    const again = await harness.launch(reopened);

    const url = first.outcome.status === 'started' ? first.outcome.url : null;
    expect(earlier).toEqual({ started: { url, choiceSaved: true }, unsettled: null });
    expect(again.outcome).toMatchObject({ status: 'started', url, isEarlier: true });
    expect(t3.threads).toHaveLength(1);

    const [another, doubled] = await Promise.all([
      harness.launch(reopened, choiceOf(), { repeat: true }),
      harness.launch(reopened, choiceOf(), { repeat: true }),
    ]);
    expect(another.outcome).toMatchObject({ status: 'started' });
    expect(another.outcome).not.toHaveProperty('isEarlier');
    expect(doubled).toEqual(another);
    expect(t3.threads).toHaveLength(2);
  });

  it('recovers a lost reply without a second thread', async () => {
    t3.failNext(LAUNCH, { type: 'drop-after-run' });

    const result = await harness.launch(await harness.open());

    expect(result.outcome.status).toBe('started');
    expect(t3.threads).toHaveLength(1);
  });

  it('never starts a second thread for an unconfirmed launch unless the owner insists', async () => {
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 6 });
    const first = await harness.open();
    const uncertain = await harness.launch(first);
    harness.clock.advance(1000);
    harness.restart();

    const reopened = await harness.open();
    const { started, unsettled } = await harness.call('local.launcher.reconcile', {
      draftId: reopened.draftId,
    });
    const refused = await harness.launch(reopened);

    expect(uncertain.outcome).toMatchObject({ status: 'failed', reason: 'uncertain' });
    expect(started).toBeNull();
    expect(unsettled).toMatchObject({ reason: 'uncertain' });
    expect(refused.outcome).toMatchObject({ status: 'failed', reason: 'uncertain' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);

    const insisted = await harness.launch(reopened, choiceOf({ action: 'propose' }), {
      repeat: true,
    });
    expect(insisted.outcome).toMatchObject({ status: 'started' });
    expect(t3.threads).toHaveLength(2);
  });

  it('finds the thread of an unconfirmed launch and finishes remembering its choice', async () => {
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 2 });
    const choice = choiceOf({ action: 'propose' });
    await harness.launch(await harness.open(), choice, { remember: true });
    harness.restart();
    const { draftId } = await harness.open();

    const earlier = await harness.call('local.launcher.reconcile', { draftId });
    const settled = await harness.call('local.launcher.reconcile', { draftId });

    const options = await harness.call('local.launcher.options', { draftId });
    await harness.launch(await harness.open(mailSource()));
    const { draftId: next } = await harness.open();
    const remembered = await harness.call('local.launcher.options', { draftId: next });

    expect(earlier).toMatchObject({ started: { choiceSaved: true }, unsettled: null });
    expect(earlier.started?.url).toContain(encodeURIComponent(t3.threads[0]?.threadId ?? '-'));
    expect(settled).toEqual(earlier);
    expect(options).toMatchObject({ preferred: choice });
    expect(remembered).toMatchObject({ preferred: choice });
    const stored = await readFile(dir.file('launcher-records.json'), 'utf8');
    const { records } = LaunchRecordsSchema.parse(JSON.parse(stored));
    expect(records.map(({ isFollowUpPending }) => isFollowUpPending)).toEqual([false, false]);
    expect(t3.callsTo(LAUNCH)).toHaveLength(2);
  });
});
