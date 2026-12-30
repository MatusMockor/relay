import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type FakeT3Server, launchRequest, sourceMessage } from './support';
import { LAUNCH, LaunchBench } from './support/launch-bench';

const LOOKUPS_PER_CHECK = 4;

let bench: LaunchBench;
let t3: FakeT3Server;

const second = launchRequest({ requestKey: 'key-2' });

const loseLaunch = async (hiddenChecks: number, request = launchRequest()): Promise<void> => {
  const hiddenLookups = LOOKUPS_PER_CHECK * hiddenChecks;
  t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups });
  expect(await bench.service().launch(request)).toMatchObject({ reason: 'uncertain' });
  bench.clock.advance(1000);
};

beforeEach(async () => {
  bench = await LaunchBench.start();
  t3 = bench.t3;
});

afterEach(() => bench.stop());

describe('LaunchService with an earlier launch of the same source', () => {
  it('knows nothing about a new source', async () => {
    expect(await bench.service().reconcile(launchRequest())).toEqual({
      started: null,
      unsettled: null,
    });
  });

  it('answers every later start with the existing thread', async () => {
    await bench.service().launch(launchRequest());
    const threadId = t3.threads[0]?.threadId;

    expect(await bench.service().launch(second)).toMatchObject({ threadId, isEarlier: true });
    expect(await bench.service().reconcile(second)).toMatchObject({
      started: { status: 'started', threadId, isEarlier: true },
      unsettled: null,
    });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
    expect(await bench.records.find('key-2')).toBeNull();
  });

  it('starts another thread on purpose and then points to the newest one', async () => {
    await bench.service().launch(launchRequest());
    bench.clock.advance(1000);

    await bench.service().launch({ ...second, repeat: true });

    expect(t3.threads).toHaveLength(2);
    expect(await bench.service().reconcile(second)).toMatchObject({
      started: { threadId: t3.threads[1]?.threadId },
    });
  });

  it('lets a second start wait for the result of the first one', async () => {
    const service = bench.service();

    const outcomes = await Promise.all([service.launch(launchRequest()), service.launch(second)]);

    const threadId = t3.threads[0]?.threadId;
    expect(outcomes).toMatchObject([{ threadId }, { threadId, isEarlier: true }]);
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('lets the waiting start run after the first one was refused', async () => {
    t3.failNext(LAUNCH, { type: 'tool-error', code: 'provider_unavailable', message: 'Busy' });
    const service = bench.service();

    const outcomes = await Promise.all([service.launch(launchRequest()), service.launch(second)]);

    expect(outcomes).toMatchObject([{ reason: 'agent-unavailable' }, { status: 'started' }]);
  });

  it('releases the source when the first start crashes', async () => {
    const service = bench.service();
    bench.records.refuseNextSave(new Error('disk full'));

    const outcomes = await Promise.allSettled([
      service.launch(launchRequest()),
      service.launch(second),
    ]);

    expect(outcomes).toMatchObject([
      { status: 'rejected', reason: { message: 'disk full' } },
      { status: 'fulfilled', value: { status: 'started' } },
    ]);
    expect(await service.launch(launchRequest())).toMatchObject({ isEarlier: true });
    expect(t3.threads).toHaveLength(1);
  });

  it('finds a lost thread after a restart, with what the owner asked to remember', async () => {
    const request = launchRequest({ remember: true });
    await loseLaunch(1, request);

    const { started, unsettled } = await bench.service().reconcile(request);

    const threadId = t3.threads[0]?.threadId;
    expect(started).toMatchObject({ threadId, isEarlier: true });
    expect(started?.followUps).toEqual([
      {
        requestKey: 'key-1',
        launchedAt: '2026-12-29T10:00:00.000Z',
        choice: request.choice,
        remember: true,
      },
    ]);
    expect(unsettled).toBeNull();
    const settled = await bench.records.find('key-1');
    expect(settled?.outcome).toMatchObject({ status: 'started', threadId });
    expect(settled?.outcome).not.toHaveProperty('followUps');
  });

  it('answers a new key with the lost thread it finds', async () => {
    await loseLaunch(1);

    expect(await bench.service().launch(second)).toMatchObject({
      threadId: t3.threads[0]?.threadId,
      isEarlier: true,
      followUps: [{ requestKey: 'key-1', remember: false }],
    });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('refuses a new key while the result is uncertain, until the owner repeats it', async () => {
    await loseLaunch(2);

    expect(await bench.service().launch(second)).toMatchObject({ reason: 'uncertain' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
    expect(await bench.records.find('key-2')).toBeNull();

    expect(await bench.service().launch({ ...second, repeat: true })).toMatchObject({
      status: 'started',
    });
    expect(t3.threads).toHaveLength(2);
    expect(await bench.service().reconcile(second)).toMatchObject({
      started: { threadId: t3.threads[1]?.threadId },
      unsettled: null,
    });
  });

  it('reports both the known thread and a later start it cannot confirm', async () => {
    await bench.service().launch(launchRequest());
    bench.clock.advance(1000);
    await loseLaunch(3, { ...second, repeat: true });

    expect(await bench.service().reconcile(second)).toMatchObject({
      started: { threadId: t3.threads[0]?.threadId },
      unsettled: { reason: 'uncertain' },
    });
  });

  it('keeps the warning about a later start when only the first one is found', async () => {
    await loseLaunch(2);
    await loseLaunch(4, { ...second, repeat: true });
    const service = bench.service();
    expect(await service.reconcile(second)).toMatchObject({
      started: null,
      unsettled: { reason: 'uncertain' },
    });

    const found = { threadId: t3.threads[0]?.threadId, followUps: [{ requestKey: 'key-1' }] };
    expect(await service.reconcile(second)).toMatchObject({
      started: found,
      unsettled: { reason: 'uncertain' },
    });
    const third = launchRequest({ requestKey: 'key-3' });
    expect(await service.launch(third)).toMatchObject({ reason: 'uncertain' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(2);

    expect(await service.reconcile(second)).toMatchObject({
      started: {
        threadId: t3.threads[1]?.threadId,
        followUps: [{ requestKey: 'key-1' }, { requestKey: 'key-2' }],
      },
      unsettled: null,
    });
  });

  it('asks for a sign-in instead of guessing', async () => {
    await loseLaunch(1);
    await bench.store.clear();

    expect(await bench.service().reconcile(launchRequest())).toMatchObject({
      started: null,
      unsettled: { reason: 'sign-in-required' },
    });
  });

  it('does not hold back another source', async () => {
    await loseLaunch(2);
    const other = launchRequest({ requestKey: 'key-2', messages: [sourceMessage({ id: 'm-2' })] });

    expect(await bench.service().launch(other)).toMatchObject({ status: 'started' });
  });
});
