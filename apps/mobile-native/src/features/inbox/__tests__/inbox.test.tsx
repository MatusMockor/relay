import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { createLocalMailClient } from '@relay/client/local';
import type { CoreHostInput } from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import type {
  IpcInvokeArgs,
  IpcInvokeChannel,
  IpcInvokeOutput,
  IpcResult,
  IpcStreamArgs,
  IpcStreamChannel,
  IpcStreamEvent,
  IpcStreamHandlers,
  IpcUnsubscribe,
  RelayBridge,
} from '@relay/shared/ipc';
import { openDatabase } from '@relay/store-sqlite';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { z } from 'zod';
import { runInProcessCore } from '../../../core/run-in-process-core';
import { memoryPlatform } from '../../../../test/support/memory-platform';
import { renderApp, renderWithClient } from '../../../../test/support/render-app';
import { InboxScreen } from '../InboxScreen';
import { ThreadRow } from '../ThreadRow';

const NOW = new Date('2026-12-04T10:00:00.000Z');

const RefreshControlSchema = z.object({
  props: z.object({ onRefresh: z.custom<() => void>((value) => typeof value === 'function') }),
});

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

class CountingBridge implements RelayBridge {
  readonly invoked: string[] = [];

  constructor(private readonly bridge: RelayBridge) {}

  invoke<C extends IpcInvokeChannel>(
    channel: C,
    ...args: IpcInvokeArgs<C>
  ): Promise<IpcResult<IpcInvokeOutput<C>>> {
    this.invoked.push(channel);
    return this.bridge.invoke(channel, ...args);
  }

  subscribe<C extends IpcStreamChannel>(
    channel: C,
    handlers: IpcStreamHandlers<IpcStreamEvent<C>>,
    ...args: IpcStreamArgs<C>
  ): IpcUnsubscribe {
    return this.bridge.subscribe(channel, handlers, ...args);
  }
}

const threadListCalls = (bridge: CountingBridge): number =>
  bridge.invoked.filter((channel) => channel === 'local.threads.list').length;

describe('inbox', () => {
  it('shows the demo threads', async () => {
    const client = createDemoMailClient({ now: () => NOW });
    const { items } = await client.listThreads({ view: 'inbox', limit: 200 });
    const first = items[0];
    expect(first).toBeDefined();

    await renderApp(client);

    expect(await screen.findByText(first?.subject ?? '')).toBeTruthy();
    expect(screen.getByText('Doručená pošta')).toBeTruthy();
    expect(screen.getAllByTestId('thread-row').length).toBeGreaterThan(1);
    expect(screen.queryByText('Načítavam poštu...')).toBeNull();
  });

  it('shows the sender e-mail when the sender name is blank', async () => {
    const { items } = await createDemoMailClient({ now: () => NOW }).listThreads({
      view: 'inbox',
      limit: 1,
    });
    const first = items[0];
    expect(first).toBeDefined();
    if (first === undefined) {
      return;
    }
    const thread = { ...first, participants: [{ name: '   ', email: 'jana@firma.sk' }] };

    await render(<ThreadRow thread={thread} now={NOW} />);

    expect(screen.getByText('jana@firma.sk')).toBeTruthy();
    expect(screen.getByTestId('thread-row').props.accessibilityLabel).toContain('od jana@firma.sk');
  });

  it('shows and announces the empty state for an account without mail', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const state = { ...buildDemoState(NOW), threads: new Map(), archive: new Map() };

    await renderApp(createDemoMailClient({ now: () => NOW, state }));

    expect(await screen.findByText('Žiadne správy')).toBeTruthy();
    expect(screen.queryByTestId('thread-row')).toBeNull();
    expect(announce).toHaveBeenCalledWith('Žiadne správy');
  });

  it('shows the error state and refetches on Skúsiť znova', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const connection = runInProcessCore(memoryPlatform(NO_DEV_TRUST), memoryDatabase);
    await connection.ready;
    await connection.shutdown();
    const bridge = new CountingBridge(connection.bridge);

    await renderWithClient(createLocalMailClient(bridge), <InboxScreen />);

    expect(await screen.findByText('Poštu sa nepodarilo načítať')).toBeTruthy();
    expect(screen.queryByText('Jadro aplikácie nebeží.')).toBeNull();
    expect(announce).toHaveBeenCalledWith('Poštu sa nepodarilo načítať');
    expect(threadListCalls(bridge)).toBe(1);

    await fireEvent.press(screen.getByText('Skúsiť znova'));

    await waitFor(() => {
      expect(threadListCalls(bridge)).toBe(2);
    });
    expect(await screen.findByText('Poštu sa nepodarilo načítať')).toBeTruthy();
  });

  it('syncs every account on pull to refresh and then reloads the list', async () => {
    const demo = createDemoMailClient({ now: () => NOW });
    const calls: string[] = [];
    const client: MailClient = {
      ...demo,
      syncNow: (accountId) => {
        calls.push(`sync:${accountId ?? 'all'}`);
        return demo.syncNow(accountId);
      },
      listThreads: (params) => {
        calls.push('list');
        return demo.listThreads(params);
      },
    };

    await renderApp(client);
    await screen.findAllByTestId('thread-row');
    const before = calls.length;

    const refreshControl = RefreshControlSchema.parse(
      screen.getByTestId('thread-list').props.refreshControl,
    );

    await act(() => {
      refreshControl.props.onRefresh();
    });

    await waitFor(() => {
      expect(calls.slice(before)).toEqual(['sync:all', 'list']);
    });
  });
});
