import { FakeT3Server } from '@relay/agent-launch/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { choiceOf, LauncherHarness } from './support/launcher-harness';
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

describe('unconfirmed launcher launch', () => {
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
    const { outcome } = await harness.call('local.launcher.reconcile', {
      draftId: reopened.draftId,
    });
    const refused = await harness.launch(reopened);

    expect(uncertain.outcome).toMatchObject({ status: 'failed', reason: 'uncertain' });
    expect(outcome).toMatchObject({ status: 'failed', reason: 'uncertain' });
    expect(refused.outcome).toMatchObject({ status: 'failed', reason: 'uncertain' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);

    const insisted = await harness.launch(reopened, choiceOf({ action: 'propose' }), {
      repeat: true,
    });
    expect(insisted.outcome).toMatchObject({ status: 'started' });
    expect(t3.threads).toHaveLength(2);
  });

  it('finds the thread of an unconfirmed launch when the message is opened again', async () => {
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 2 });
    await harness.launch(await harness.open());
    harness.restart();
    const { draftId } = await harness.open();

    const earlier = await harness.call('local.launcher.reconcile', { draftId });
    const settled = await harness.call('local.launcher.reconcile', { draftId });

    expect(earlier.outcome).toMatchObject({
      status: 'started',
      threadId: t3.threads[0]?.threadId,
      isEarlier: true,
    });
    expect(settled.outcome).toBeNull();
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });
});
