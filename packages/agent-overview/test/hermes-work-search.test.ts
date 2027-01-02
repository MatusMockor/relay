import { AgentWorkSearchSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HermesStub } from './support/hermes-stub';
import { hermesWork } from './support/hermes-work';

const { signal } = new AbortController();
const at = (iso: string) => Date.parse(iso) / 1000;

let stub: HermesStub;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', {
    displayName: 'Práca',
    live: [
      { id: 'l1', title: 'Plán záhrady', started_at: at('2026-01-02T08:00:00Z'), running: true },
      { id: 'l2', title: 'Iné', started_at: at('2026-01-02T08:00:00Z') },
    ],
    stored: [{ id: 's1', title: 'Starý plán', started_at: at('2025-03-01T08:00:00Z') }],
  });
  stub.profiles.set('home', {
    stored: [
      {
        id: 'h1',
        title: 'PLÁN výletu',
        started_at: at('2025-05-01T08:00:00Z'),
        last_active_at: at('2025-06-01T08:00:00Z'),
      },
    ],
  });
});

afterEach(async () => {
  await stub.stop();
});

const search = async (query: string) => {
  const found = await hermesWork(stub).search(query, signal);
  expect(AgentWorkSearchSchema.safeParse(found).error).toBeUndefined();
  return found;
};

describe('searching older Hermes conversations', () => {
  it('finds live and stored ones in every profile, newest first', async () => {
    expect(await search(' plán ')).toEqual({
      complete: true,
      hits: [
        {
          ref: { source: 'hermes', profile: 'work', sessionId: 'l1' },
          title: 'Plán záhrady',
          place: 'Práca',
          code: null,
          at: '2026-01-02T08:00:00.000Z',
          state: 'working',
        },
        {
          ref: { source: 'hermes', profile: 'home', sessionId: 'h1' },
          title: 'PLÁN výletu',
          place: 'home',
          code: null,
          at: '2025-06-01T08:00:00.000Z',
          state: null,
        },
        {
          ref: { source: 'hermes', profile: 'work', sessionId: 's1' },
          title: 'Starý plán',
          place: 'Práca',
          code: null,
          at: '2025-03-01T08:00:00.000Z',
          state: null,
        },
      ],
    });
  });

  it('finds a conversation by its id and nothing for another text', async () => {
    expect((await search('H1')).hits.map(({ ref }) => ref)).toMatchObject([{ sessionId: 'h1' }]);
    expect(await search('chýba')).toEqual({ hits: [], complete: true });
  });

  it('only lists', async () => {
    await search('plán');
    expect(new Set(stub.calls.map(({ method }) => method))).toEqual(
      new Set(['profiles.list', 'session.list']),
    );
    await expect.poll(() => stub.openSockets).toBe(0);
  });

  it('says when a profile cannot be read', async () => {
    stub.profiles.set('home', { fails: true });
    const { hits, complete } = await search('plán');
    expect([hits.length, complete]).toEqual([2, false]);
  });

  it('says when the server has more', async () => {
    const stored = Array.from({ length: 51 }, (_, index) => ({
      id: `x${String(index)}`,
      title: 'Plán',
      started_at: at('2025-01-01T08:00:00Z') + index,
    }));
    stub.profiles.set('home', { stored });
    stub.profiles.set('third', { stored: stored.slice(1) });
    const { hits, complete } = await search('plán');
    expect([hits.length, complete]).toEqual([100, false]);
  });

  it('fails when no profile can be read', async () => {
    stub.profiles.set('work', { fails: true });
    stub.profiles.set('home', { fails: true });
    await expect(search('plán')).rejects.toMatchObject({ name: 'HermesRefusal' });
  });
});
