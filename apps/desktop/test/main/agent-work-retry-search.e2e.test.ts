import { AgentSourceError, changedWork } from '@relay/agent-overview';
import type { AgentWorkWrite } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectOk } from './support/agent-overview-world';
import { AgentWorkWorld } from './support/agent-work-world';
import { HERMES_REF, PAPERCLIP_REF, workDetail } from './support/stub-agent-work';

const KEY = '44444444-4444-4444-8444-444444444444';
const OTHER_KEY = '55555555-5555-4555-8555-555555555555';
const DONE = { status: 'done', value: null } as const;

describe('retry, search and recipients over IPC', () => {
  let world: AgentWorkWorld;

  beforeEach(async () => {
    world = await AgentWorkWorld.start();
  });

  afterEach(async () => {
    await world.close();
  });

  const retry = (requestKey = KEY, retryKey = world.key('paperclip', 'failed-run')) =>
    world.bridge.invoke('local.agentWork.retry', {
      ref: PAPERCLIP_REF,
      sourceKey: world.sourceKey('paperclip'),
      retryKey,
      requestKey,
    });

  it('marks the retry of a shown run with the source it came from', async () => {
    const watched = world.watch(PAPERCLIP_REF);
    await expect.poll(() => world.paperclip.live.length).toBe(1);
    world.paperclip.live[0]?.emit({
      type: 'detail',
      detail: {
        ...workDetail(PAPERCLIP_REF),
        retry: { key: 'failed-run', label: 'Skúsiť znova' },
      },
    });

    await expect.poll(() => watched.events.length).toBe(1);
    expect(watched.events[0]).toMatchObject({
      detail: { retry: { key: world.key('paperclip', 'failed-run'), label: 'Skúsiť znova' } },
    });
  });

  it('makes one request of two clicks on the same failed run', async () => {
    let release: (outcome: AgentWorkWrite<null>) => void = () => undefined;
    world.paperclip.onRetry = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const clicks = Promise.all([retry(), retry(OTHER_KEY)]);
    await expect.poll(() => world.paperclip.retries.length).toBe(1);
    release(DONE);

    expect((await clicks).map(expectOk)).toEqual([DONE, DONE]);
    expect(world.paperclip.retries).toEqual([
      { ref: PAPERCLIP_REF, retryKey: 'failed-run', requestKey: KEY },
    ]);
  });

  it('keeps an unconfirmed retry uncertain and never repeats it by itself', async () => {
    world.paperclip.onRetry = () => Promise.reject(new Error('socket hang up'));

    expect(expectOk(await retry())).toMatchObject({ status: 'uncertain' });
    expect(world.paperclip.retries).toHaveLength(1);
  });

  it('says plainly why a retry was refused and lets the owner try again', async () => {
    world.paperclip.onRetry = () => Promise.reject(changedWork());
    expect(await retry()).toMatchObject({ ok: false, error: { code: 'conflict' } });

    world.paperclip.onRetry = () => Promise.resolve(DONE);
    expect(expectOk(await retry())).toEqual(DONE);
  });

  it('sends no retry to a source whose address changed or that is hidden', async () => {
    const retryKey = world.key('paperclip', 'failed-run');
    const sourceKey = world.sourceKey('paperclip');
    await world.move('paperclip');
    expect(
      await world.bridge.invoke('local.agentWork.retry', {
        ref: PAPERCLIP_REF,
        sourceKey,
        retryKey,
        requestKey: KEY,
      }),
    ).toMatchObject({ ok: false, error: { code: 'conflict' } });
    await world.hide(['paperclip']);
    expect(await retry()).toMatchObject({ ok: false, error: { code: 'forbidden' } });

    expect(world.paperclip.retries).toEqual([]);
  });

  it('searches only the source that was asked', async () => {
    const hit = {
      ref: PAPERCLIP_REF,
      title: 'Porovnanie ponúk',
      place: 'Ukážková firma',
      code: 'UKA-3',
      at: '2026-11-02T09:00:00.000Z',
      state: 'done' as const,
    };
    world.paperclip.onSearch = () => Promise.resolve({ hits: [hit], complete: false });

    expect(
      expectOk(
        await world.bridge.invoke('local.agentWork.search', {
          source: 'paperclip',
          query: ' ponuky ',
        }),
      ),
    ).toEqual({ hits: [hit], complete: false });
    expect([world.paperclip.searches, world.hermes.searches]).toEqual([['ponuky'], []]);
  });

  it('reports a failed search and searches nothing in a hidden source', async () => {
    world.hermes.onSearch = () =>
      Promise.reject(new AgentSourceError('offline', 'Hermes je nedostupný.'));
    const search = () =>
      world.bridge.invoke('local.agentWork.search', { source: 'hermes', query: 'porada' });
    expect(await search()).toMatchObject({
      ok: false,
      error: { code: 'provider_error', message: 'Hermes je nedostupný.' },
    });

    await world.hide(['hermes']);
    expect(await search()).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    expect(world.hermes.searches).toHaveLength(1);
  });

  it('gives recipients of one source while the other one does not answer', async () => {
    world.paperclip.onTargets = () => new Promise(() => undefined);

    expect(
      expectOk(await world.bridge.invoke('local.agentWork.targets', { source: 'hermes' })),
    ).toEqual({
      hermes: [{ profile: HERMES_REF.profile, label: 'Hlavný profil' }],
      paperclip: null,
      problems: {},
      sourceKeys: { hermes: world.sourceKey('hermes') },
    });
  });
});
