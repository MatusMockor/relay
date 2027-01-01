import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LaunchContinuation, LaunchRequest } from '../src';
import { type FakeT3Server, launchRequest, onMac, sourceMessage } from './support';
import { LAUNCH, LaunchBench } from './support/launch-bench';

const LOOKUPS_PER_CHECK = 4;

const ownRequest = (): LaunchRequest =>
  launchRequest({
    container: {
      kind: 'own',
      workspaceId: null,
      containerId: 'new-work',
      name: null,
      url: null,
    },
    messages: [sourceMessage({ id: 'own-1', text: 'Pridaj export do CSV.', url: null })],
  });

const request = ownRequest();
const again: LaunchContinuation = { ...request, acceptedRisk: 'none' };

let bench: LaunchBench;
let t3: FakeT3Server;

const loseLaunch = async (hiddenChecks = 2): Promise<void> => {
  t3.failNext(LAUNCH, {
    type: 'drop-after-run',
    hiddenLookups: LOOKUPS_PER_CHECK * hiddenChecks,
  });
  expect(await bench.service().launch(request)).toMatchObject({ reason: 'uncertain' });
  bench.clock.advance(1000);
};

const sent = (): unknown[] =>
  t3.callsTo(LAUNCH).map(({ clientRequestId, projectId }) => ({ clientRequestId, projectId }));

const ORIGINAL = { clientRequestId: request.requestKey, projectId: request.choice.projectId };

beforeEach(async () => {
  bench = await LaunchBench.start();
  t3 = bench.t3;
});

afterEach(() => bench.stop());

describe('continuing a launch whose answer was lost', () => {
  it('sends the original key and target again and gets the same thread', async () => {
    await loseLaunch();
    const outcome = await bench.service().continueLaunch(again);

    expect(outcome).toMatchObject({ status: 'started', threadId: t3.threads[0]?.threadId });
    expect(t3.threads).toHaveLength(1);
    expect(sent()).toEqual([ORIGINAL, ORIGINAL]);
    expect(await bench.service().reconcile(request)).toMatchObject({
      started: { threadId: t3.threads[0]?.threadId },
      unsettled: null,
    });
  });

  it('starts the thread when the first request never ran', async () => {
    t3.failNext(LAUNCH, { type: 'drop-before-run' });
    await bench.service().launch(request);

    expect(t3.threads).toHaveLength(0);
    expect(await bench.service().continueLaunch(again)).toMatchObject({ status: 'started' });
    expect(t3.threads).toHaveLength(1);
  });

  it('keeps the launch uncertain and its key when the next attempt is refused', async () => {
    await loseLaunch(3);
    t3.failNext(LAUNCH, { type: 'tool-error', code: 'provider_unavailable', message: 'Busy' });

    expect(await bench.service().continueLaunch(again)).toMatchObject({
      reason: 'agent-unavailable',
      mayHaveStarted: true,
    });
    expect(await bench.service().reconcile(request)).toMatchObject({
      unsettled: { reason: 'uncertain' },
    });
    await bench.service().continueLaunch(again);
    expect(sent()).toEqual([ORIGINAL, ORIGINAL, ORIGINAL]);
    expect(t3.threads).toHaveLength(1);
  });

  it('keeps the launch uncertain when its agent is gone', async () => {
    await loseLaunch(3);
    const providers = t3.state.local.providers.splice(0);

    expect(await bench.service().continueLaunch(again)).toMatchObject({
      reason: 'agent-unavailable',
      mayHaveStarted: true,
    });
    t3.state.local.providers.push(...providers);
    expect(await bench.service().reconcile(request)).toMatchObject({
      unsettled: { reason: 'uncertain' },
    });
  });

  it('answers two continuations with one thread', async () => {
    await loseLaunch();
    const service = bench.service();
    const outcomes = await Promise.all([
      service.continueLaunch(again),
      service.continueLaunch(again),
    ]);

    const threadId = t3.threads[0]?.threadId;
    expect(outcomes).toMatchObject([{ threadId }, { threadId, isEarlier: true }]);
    expect(t3.threads).toHaveLength(1);
  });

  it('knows that the same sign-in cannot make a second thread', async () => {
    await loseLaunch();

    expect(await bench.service().reconcile(request)).toMatchObject({
      unsettled: { reason: 'uncertain', repeatRisk: 'none' },
    });
  });

  it('warns that T3 Code does not know the launch of an earlier sign-in', async () => {
    await loseLaunch();
    await bench.signIn('auto-accept-edits');

    expect(await bench.service().reconcile(request)).toMatchObject({
      unsettled: { reason: 'uncertain', repeatRisk: 'new-sign-in' },
    });
    expect(await bench.service().continueLaunch(again)).toMatchObject({
      reason: 'uncertain',
      repeatRisk: 'new-sign-in',
    });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
    await bench.service().continueLaunch({ ...again, acceptedRisk: 'new-sign-in' });
    expect(t3.threads).toHaveLength(2);
  });

  it('warns that a renewed link to another machine may hide the launch', async () => {
    t3.linkMachine({ environmentId: 'env-mac' });
    const linked = { ...request, choice: { ...request.choice, ...onMac } };
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: LOOKUPS_PER_CHECK * 2 });
    await bench.service().launch(linked);

    expect(await bench.service().reconcile(linked)).toMatchObject({
      unsettled: { repeatRisk: 'linked-machine' },
    });
  });

  it('has nothing to continue without an earlier launch', async () => {
    expect(await bench.service().continueLaunch(again)).toMatchObject({
      status: 'failed',
      reason: 'unavailable',
    });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);
  });
});
