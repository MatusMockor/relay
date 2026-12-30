import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { launchRequest } from './support';
import { LAUNCH, LaunchBench } from './support/launch-bench';

const repeated = launchRequest({ requestKey: 'key-2', repeat: true, remember: true });

let bench: LaunchBench;

beforeEach(async () => {
  bench = await LaunchBench.start();
});

afterEach(() => bench.stop());

describe('the work that follows a started thread', () => {
  it('is offered again after a crash until it is completed', async () => {
    const request = launchRequest({ remember: true });
    await bench.service().launch(request);

    const { started } = await bench.service().reconcile(request);
    expect(started?.followUps).toEqual([
      {
        requestKey: 'key-1',
        launchedAt: '2026-12-29T10:00:00.000Z',
        choice: request.choice,
        remember: true,
      },
    ]);
    expect(await bench.service().launch(request)).toHaveProperty('followUps');

    await bench.service().complete('key-1');

    const settled = await bench.service().reconcile(request);
    expect(settled.started).toMatchObject({ threadId: started?.threadId, isEarlier: true });
    expect(settled.started).not.toHaveProperty('followUps');
    expect(await bench.service().launch(request)).not.toHaveProperty('followUps');
  });

  it('is offered for every start of the source with the time of that start', async () => {
    await bench.service().launch(launchRequest());
    bench.clock.advance(60_000);
    await bench.service().launch(repeated);

    const { started } = await bench.service().reconcile(repeated);

    expect(started?.followUps).toMatchObject([
      { requestKey: 'key-1', launchedAt: '2026-12-29T10:00:00.000Z', remember: false },
      { requestKey: 'key-2', launchedAt: '2026-12-29T10:01:00.000Z', remember: true },
    ]);
  });

  it('cannot be completed before the thread is confirmed', async () => {
    bench.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 4 });
    await bench.service().launch(launchRequest());

    await bench.service().complete('key-1');
    await bench.service().complete('unknown');

    const { started } = await bench.service().reconcile(launchRequest());
    expect(started?.followUps).toHaveLength(1);
  });
});
