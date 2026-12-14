import type { MailClient } from '@relay/client';
import { createDemoMailClient, DemoRefreshes } from '@relay/client/demo';
import { ClientProvider } from '@relay/client/react';
import type { AccountId, FolderRefreshRequest } from '@relay/shared';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { emitAppState } from '../../../../test/support/power-harness';
import { refreshRequestFor } from '../refresh-request';
import { REFRESH_SPINNER_CAP_MS, usePullToRefresh } from '../use-pull-to-refresh';

const NOW = new Date('2026-12-04T10:00:00.000Z');
const INBOX: FolderRefreshRequest = { role: 'inbox' };
const SLOW_REFRESH_MS = 60_000;
const QUICK_REFRESH_MS = 1_000;

const demoRefreshing = (durationMs: number) => {
  const refreshes = new DemoRefreshes(durationMs);
  return { refreshes, client: createDemoMailClient({ now: () => NOW, refreshes }) };
};

const renderRefresh = async (client: MailClient, afterSync: () => Promise<unknown>) => {
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <ClientProvider client={client}>{children}</ClientProvider>
  );
  return renderHook(() => usePullToRefresh(INBOX, afterSync), { wrapper });
};

const pass = async (ms: number): Promise<void> => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};

describe('usePullToRefresh', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('hides the spinner after the cap while the refresh goes on and reloads the list later', async () => {
    const { client, refreshes } = demoRefreshing(SLOW_REFRESH_MS);
    const reloads: string[] = [];
    const { result } = await renderRefresh(client, () => {
      reloads.push('list');
      return Promise.resolve();
    });

    await act(() => {
      result.current.refresh();
    });
    expect(result.current.refreshing).toBe(true);
    expect(refreshes.requests).toEqual([INBOX]);

    await pass(REFRESH_SPINNER_CAP_MS - 1);
    expect(result.current.refreshing).toBe(true);
    await pass(1);
    expect(result.current.refreshing).toBe(false);
    expect(reloads).toEqual([]);

    await pass(SLOW_REFRESH_MS);
    expect(reloads).toEqual(['list']);
    expect(result.current.refreshing).toBe(false);
  });

  it('stops the spinner as soon as the refresh is done', async () => {
    const { client } = demoRefreshing(QUICK_REFRESH_MS);
    const reloads: string[] = [];
    const { result } = await renderRefresh(client, () => {
      reloads.push('list');
      return Promise.resolve();
    });

    await act(() => {
      result.current.refresh();
    });
    await pass(QUICK_REFRESH_MS);

    expect(result.current.refreshing).toBe(false);
    expect(reloads).toEqual(['list']);
  });

  it('resets the spinner when the app leaves the foreground and keeps it off on return', async () => {
    const { client } = demoRefreshing(SLOW_REFRESH_MS);
    const { result } = await renderRefresh(client, () => Promise.resolve());
    await act(() => {
      result.current.refresh();
    });
    expect(result.current.refreshing).toBe(true);

    await act(async () => {
      Reflect.set(AppState, 'currentState', 'background');
      await emitAppState('background');
    });
    expect(result.current.refreshing).toBe(false);

    await act(async () => {
      Reflect.set(AppState, 'currentState', 'active');
      await emitAppState('active');
    });
    expect(result.current.refreshing).toBe(false);

    await act(() => {
      result.current.refresh();
    });
    expect(result.current.refreshing).toBe(true);
  });
});

describe('refreshRequestFor', () => {
  it('targets the folder of the view within the account scope', () => {
    const account = 'acc_1' as AccountId;

    expect(refreshRequestFor('inbox', 'all')).toEqual({ role: 'inbox' });
    expect(refreshRequestFor('done', account)).toEqual({ role: 'inbox', accountIds: [account] });
    expect(refreshRequestFor('sent', 'all')).toEqual({ role: 'sent' });
    expect(refreshRequestFor('archive', account)).toEqual({
      role: 'archive',
      accountIds: [account],
    });
  });
});
