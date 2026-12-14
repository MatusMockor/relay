import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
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

const pendingRefresh = () => {
  const requests: FolderRefreshRequest[] = [];
  let finish: () => void = () => undefined;
  const demo = createDemoMailClient({ now: () => NOW });
  const client: MailClient = {
    ...demo,
    refreshFolder: (request) => {
      requests.push(request);
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    },
  };
  return {
    client,
    requests,
    finish: () => {
      finish();
    },
  };
};

const renderRefresh = async (client: MailClient, afterSync: () => Promise<unknown>) => {
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <ClientProvider client={client}>{children}</ClientProvider>
  );
  return renderHook(() => usePullToRefresh(INBOX, afterSync), { wrapper });
};

describe('usePullToRefresh', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('hides the spinner after the cap while the refresh goes on and reloads the list later', async () => {
    jest.useFakeTimers({ now: NOW });
    const refresh = pendingRefresh();
    const reloads: string[] = [];
    const { result } = await renderRefresh(refresh.client, () => {
      reloads.push('list');
      return Promise.resolve();
    });

    await act(() => {
      result.current.refresh();
    });
    expect(result.current.refreshing).toBe(true);
    expect(refresh.requests).toEqual([INBOX]);

    await act(() => {
      jest.advanceTimersByTime(REFRESH_SPINNER_CAP_MS - 1);
    });
    expect(result.current.refreshing).toBe(true);
    await act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current.refreshing).toBe(false);
    expect(reloads).toEqual([]);

    await act(async () => {
      refresh.finish();
      await Promise.resolve();
    });
    expect(reloads).toEqual(['list']);
    expect(result.current.refreshing).toBe(false);
  });

  it('stops the spinner as soon as the refresh is done', async () => {
    const refresh = pendingRefresh();
    const { result } = await renderRefresh(refresh.client, () => Promise.resolve());

    await act(() => {
      result.current.refresh();
    });
    await act(async () => {
      refresh.finish();
      await Promise.resolve();
    });

    expect(result.current.refreshing).toBe(false);
  });

  it('resets the spinner when the app leaves the foreground and keeps it off on return', async () => {
    const refresh = pendingRefresh();
    const { result } = await renderRefresh(refresh.client, () => Promise.resolve());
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
