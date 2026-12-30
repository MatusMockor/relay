import { ProviderError } from '@relay/engine';
import { describe, expect, it } from 'vitest';
import { collectPages } from '../src/api/collect-pages';

const ENOUGH_CALLS = 500;

const pagesOf = (nextOf: (cursor: string | null) => string | null) => {
  const cursors: (string | null)[] = [];
  const load = (cursor: string | null) => {
    cursors.push(cursor);
    const nextCursor = cursors.length < ENOUGH_CALLS ? nextOf(cursor) : null;
    return Promise.resolve({ items: [cursor ?? 'start'], nextCursor });
  };
  return { cursors, load };
};

describe('pages of a Slack list', () => {
  it('joins every page until the cursor ends', async () => {
    const { load } = pagesOf((cursor) => (cursor === null ? 'a' : null));

    expect(await collectPages(load)).toEqual(['start', 'a']);
  });

  it('refuses a list whose cursor repeats instead of taking a part for the whole', async () => {
    const { cursors, load } = pagesOf((cursor) => (cursor === 'a' ? 'b' : 'a'));

    await expect(collectPages(load)).rejects.toBeInstanceOf(ProviderError);
    expect(cursors).toEqual([null, 'a', 'b']);
  });

  it('refuses a list that never ends', async () => {
    const { cursors, load } = pagesOf((cursor) => String(Number(cursor ?? '0') + 1));

    await expect(collectPages(load)).rejects.toBeInstanceOf(ProviderError);
    expect(cursors).toHaveLength(200);
  });
});
