import { createDemoMailClient, DemoRefreshes } from '@relay/client/demo';
import type { RealtimeEvent } from '@relay/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

const progressOf = (events: readonly RealtimeEvent[]) =>
  events.flatMap((event) =>
    event.type === 'sync.progress' ? [[event.data.accountId, event.data.phase]] : [],
  );

describe('demo folder refresh', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports progress of the requested accounts until the refresh takes its time', async () => {
    vi.useFakeTimers();
    const refreshes = new DemoRefreshes(3_000);
    const client = createDemoMailClient({ refreshes });
    const [account] = await client.listAccounts();
    const accountId = account?.id;
    expect(accountId).toBeDefined();
    const events: RealtimeEvent[] = [];
    client.subscribe((event) => events.push(event));
    let done = false;

    const refreshing = client
      .refreshFolder({ role: 'inbox', accountIds: accountId === undefined ? [] : [accountId] })
      .then(() => {
        done = true;
      });
    await vi.advanceTimersByTimeAsync(2_999);

    expect(done).toBe(false);
    expect(progressOf(events)).toEqual([[accountId, 'messages']]);
    await vi.advanceTimersByTimeAsync(1);
    await refreshing;
    expect(progressOf(events)).toEqual([
      [accountId, 'messages'],
      [accountId, 'idle'],
    ]);
    expect(refreshes.requests).toEqual([{ role: 'inbox', accountIds: [accountId] }]);
  });
});
