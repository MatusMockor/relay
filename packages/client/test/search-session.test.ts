import { EMPTY_SESSION, localResults, mergeLocal, mergeServer, serverResults } from '@relay/client';
import { buildDemoState } from '@relay/client/demo';
import type { ThreadSummary } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const threads = [...buildDemoState(new Date()).threads.values()].map((record) => record.summary);

const [a, b, c] = threads as [ThreadSummary, ThreadSummary, ThreadSummary, ...ThreadSummary[]];

const keys = (results: readonly { readonly key: string }[]) => results.map((item) => item.key);

describe('search session', () => {
  it('keeps the local order for the same query and appends new local results', () => {
    const first = mergeLocal(EMPTY_SESSION, 'q', [a, b]);
    const next = mergeLocal(first, 'q', [c, b, a]);

    expect(keys(localResults(next))).toEqual([a.id, b.id, c.id]);
  });

  it('starts over for a new query', () => {
    const first = mergeLocal(EMPTY_SESSION, 'q', [a]);
    const next = mergeLocal(first, 'r', [b]);

    expect(keys(localResults(next))).toEqual([b.id]);
  });

  it('appends server hits once, skips local ones and keeps them out of the local section later', () => {
    const local = mergeLocal(EMPTY_SESSION, 'q', [a]);
    const withServer = mergeServer(local, 'q', [a, b, b]);
    const again = mergeServer(withServer, 'q', [b]);
    const stale = mergeServer(again, 'old', [c]);
    const refreshed = mergeLocal(stale, 'q', [a, b]);

    expect(keys(localResults(refreshed))).toEqual([a.id]);
    expect(keys(serverResults(refreshed))).toEqual([b.id]);
  });
});
