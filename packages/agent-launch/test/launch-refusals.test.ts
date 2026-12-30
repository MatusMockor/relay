import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LaunchService } from '../src';
import { fakeProvider, type FakeT3Server, launchRequest, onMac, requestWith } from './support';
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

describe('a launch that cannot run', () => {
  it('refuses a model that is gone and lets T3 judge one outside a short list', async () => {
    const goneModel = requestWith({ model: 'gone' });
    expect(await service.launch(goneModel)).toMatchObject({ reason: 'agent-unavailable' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);

    t3.state.local.providers = [fakeProvider({ omittedModels: 3 })];
    await service.launch(goneModel);
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it.each([
    ['approval-required', 'fix'],
    ['read-only', 'check'],
  ] as const)('with %s access refuses %s instead of raising it', async (access, action) => {
    await bench.signIn(access);

    const outcome = await service.launch(requestWith({ action }));

    expect(outcome).toMatchObject({ reason: 'access-denied' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);
  });

  it('refuses an agent that cannot run in the mode of the action', async () => {
    t3.state.local.providers = [fakeProvider({ runtimeModes: ['full-access'] })];

    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'agent-unavailable' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);
  });

  it('names a missing project, a missing sign-in and a stopped T3 Code', async () => {
    const missing = requestWith({ projectId: 'gone' });
    expect(await service.launch(missing)).toMatchObject({ reason: 'project-missing' });

    t3.revokeTokens();
    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'sign-in-required' });

    await t3.stop();
    expect(await bench.service().launch(launchRequest())).toMatchObject({ reason: 'unavailable' });
  });

  it.each([
    [{ status: 'unreachable' }, 'machine-offline'],
    [{ status: 'expired' }, 'machine-expired'],
    [{ access: 'read-only' }, 'access-denied'],
  ] as const)('refuses a linked machine with %j', async (state, reason) => {
    t3.linkMachine({ environmentId: 'env-mac', ...state });

    expect(await service.launch(requestWith(onMac))).toMatchObject({ reason });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);
  });

  it('refuses a machine that is no longer linked', async () => {
    expect(await service.launch(requestWith(onMac))).toMatchObject({ reason: 'unavailable' });
  });
});
