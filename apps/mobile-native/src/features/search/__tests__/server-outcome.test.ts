import { OFFLINE_NOTE, PARTIAL_NOTE, type SearchResult } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { ServerSearchState } from '@relay/client/react';
import type { ThreadSummary } from '@relay/shared';
import { serverOutcomeOf } from '../server-outcome';

const someThreads = async (): Promise<readonly ThreadSummary[]> =>
  (await createDemoMailClient().listThreads({ view: 'inbox', limit: 2 })).items;

const answer = (
  status: 'ok' | 'partial' | 'offline',
  threads: readonly ThreadSummary[],
): ServerSearchState => ({ status, key: 'kalamár', threads });

const resultsOf = (threads: readonly ThreadSummary[]): SearchResult[] =>
  threads.map((thread) => ({ key: thread.id, source: 'server', thread }));

describe('server search outcome', () => {
  it('announces an offline answer as offline', () => {
    expect(serverOutcomeOf(answer('offline', []), [])).toBe(OFFLINE_NOTE);
  });

  it('adds the partial note to a partial answer', async () => {
    const threads = await someThreads();

    expect(serverOutcomeOf(answer('partial', []), [])).toBe(
      `Na serveri sme nič nenašli. ${PARTIAL_NOTE}`,
    );
    expect(serverOutcomeOf(answer('partial', threads), resultsOf(threads))).toBe(
      `Na serveri: 2 výsledky ${PARTIAL_NOTE}`,
    );
  });

  it('announces a complete answer without a note', async () => {
    const threads = await someThreads();

    expect(serverOutcomeOf(answer('ok', []), [])).toBe('Na serveri sme nič nenašli.');
    expect(serverOutcomeOf(answer('ok', threads), [])).toBe('Na serveri nie je nič nové.');
    expect(serverOutcomeOf(answer('ok', threads), resultsOf(threads))).toBe(
      'Na serveri: 2 výsledky',
    );
  });
});
