import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type LaunchService, threadUrl } from '../src';
import { type FakeT3Server, launchRequest, onMac, requestWith } from './support';
import { LAUNCH, LaunchBench } from './support/launch-bench';

let bench: LaunchBench;
let t3: FakeT3Server;
let service: LaunchService;

beforeEach(async () => {
  bench = await LaunchBench.start();
  t3 = bench.t3;
  service = bench.service();
});

afterEach(() => bench.stop());

describe('LaunchService', () => {
  it.each([
    ['check', 'approval-required', 'root'],
    ['propose', 'approval-required', 'root'],
    ['fix', 'auto-accept-edits', 'worktree'],
  ] as const)('starts %s with every mode stated', async (action, runtimeMode, workspace) => {
    const outcome = await service.launch(requestWith({ action }));

    const threadId = t3.threads[0]?.threadId ?? '';
    expect(outcome).toEqual({
      status: 'started',
      environmentId: 'env-local',
      threadId,
      url: threadUrl('env-local', threadId),
      followUps: [
        {
          requestKey: 'key-1',
          launchedAt: '2026-12-29T10:00:00.000Z',
          choice: requestWith({ action }).choice,
          remember: false,
        },
      ],
    });
    expect(t3.callsTo(LAUNCH)[0]).toMatchObject({
      projectId: 'project-1',
      modelSelection: { instanceId: 'agent-1', model: 'model-1' },
      runtimeMode,
      interactionMode: 'default',
      workspaceStrategy: { type: workspace },
      clientRequestId: 'key-1',
    });
    expect((await bench.records.find('key-1'))?.outcome).toEqual({
      status: 'started',
      environmentId: 'env-local',
      threadId,
      url: threadUrl('env-local', threadId),
    });
  });

  it('starts one thread for a double click, a repeat and a restart of the service', async () => {
    const [first, second] = await Promise.all([
      service.launch(launchRequest()),
      service.launch(launchRequest()),
    ]);
    const repeated = await service.launch(launchRequest());
    const afterRestart = await bench.service().launch(launchRequest());

    expect([second, repeated, afterRestart]).toEqual([first, first, first]);
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('keeps the first thread even after a new sign-in', async () => {
    const first = await service.launch(launchRequest());
    await bench.signIn('auto-accept-edits');

    expect(await service.launch(launchRequest())).toEqual(first);
    expect(t3.threads).toHaveLength(1);
  });

  it('finds the thread of a lost reply, also when it shows up late', async () => {
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 2 });

    const outcome = await service.launch(launchRequest());

    expect(outcome).toMatchObject({ status: 'started', threadId: t3.threads[0]?.threadId });
    expect(bench.waited).toEqual([0, 1000, 2000]);
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it.each([202, 502])('looks for the thread after HTTP %i without a result', async (status) => {
    t3.failNext(LAUNCH, { type: 'http-status', status, run: true });

    expect(await service.launch(launchRequest())).toMatchObject({ status: 'started' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('never launches again while the result is uncertain', async () => {
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 8 });

    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'uncertain' });
    expect(await bench.service().launch(launchRequest())).toMatchObject({ reason: 'uncertain' });
    expect(await service.launch(launchRequest())).toMatchObject({ status: 'started' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
    expect(t3.threads).toHaveLength(1);
  });

  it('stays uncertain when the sign-in ended before the answer was known', async () => {
    t3.failNext(LAUNCH, { type: 'drop-before-run' });
    await service.launch(launchRequest());
    await bench.store.clear();
    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'sign-in-required' });

    await bench.signIn('auto-accept-edits');
    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'uncertain' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('does not relaunch after a crash between sending and saving', async () => {
    await bench.records.save({
      requestKey: 'key-1',
      sourceFingerprint: 'source-1',
      container: launchRequest().container,
      choice: launchRequest().choice,
      remember: false,
      outcome: { status: 'failed', reason: 'uncertain', detail: '' },
      isFollowUpPending: false,
      createdAt: '2026-12-29T09:59:00.000Z',
    });

    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'uncertain' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);
  });

  it('may try again after a clear refusal', async () => {
    t3.failNext(LAUNCH, { type: 'tool-error', code: 'provider_unavailable', message: 'Busy' });
    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'agent-unavailable' });

    expect(await service.launch(launchRequest())).toMatchObject({ status: 'started' });
  });

  it('looks for a lost thread on the machine of the first attempt', async () => {
    t3.linkMachine({ environmentId: 'env-mac' });
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 4 });
    await service.launch(requestWith(onMac));

    const outcome = await service.launch(launchRequest());

    expect(outcome).toMatchObject({ status: 'started', environmentId: 'env-mac' });
    expect(t3.threads).toHaveLength(1);
  });
});
