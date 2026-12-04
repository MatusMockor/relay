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
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { runInProcessCore } from '../../../core/run-in-process-core';
import { memoryPlatform } from '../../../../test/support/memory-platform';
import { renderApp, renderWithClient } from '../../../../test/support/render-app';
import { InboxScreen } from '../InboxScreen';

const NOW = new Date('2026-12-04T10:00:00.000Z');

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

  it('shows the empty state for an account without mail', async () => {
    const state = { ...buildDemoState(NOW), threads: new Map(), archive: new Map() };

    await renderApp(createDemoMailClient({ now: () => NOW, state }));

    expect(await screen.findByText('Žiadne správy')).toBeTruthy();
    expect(screen.queryByTestId('thread-row')).toBeNull();
  });

  it('shows the error state and refetches on Skúsiť znova', async () => {
    const connection = runInProcessCore(memoryPlatform(NO_DEV_TRUST), memoryDatabase);
    await connection.ready;
    await connection.shutdown();
    const bridge = new CountingBridge(connection.bridge);

    await renderWithClient(createLocalMailClient(bridge), <InboxScreen />);

    expect(await screen.findByText('Poštu sa nepodarilo načítať')).toBeTruthy();
    expect(screen.queryByText('Jadro aplikácie nebeží.')).toBeNull();
    expect(threadListCalls(bridge)).toBe(1);

    await fireEvent.press(screen.getByText('Skúsiť znova'));

    await waitFor(() => {
      expect(threadListCalls(bridge)).toBe(2);
    });
    expect(await screen.findByText('Poštu sa nepodarilo načítať')).toBeTruthy();
  });

  it('syncs every account on pull to refresh', async () => {
    const demo = createDemoMailClient({ now: () => NOW });
    const synced: (string | undefined)[] = [];
    const client: MailClient = {
      ...demo,
      syncNow: (accountId) => {
        synced.push(accountId);
        return demo.syncNow(accountId);
      },
    };

    await renderApp(client);
    await screen.findAllByTestId('thread-row');

    await fireEvent(screen.getByTestId('thread-list'), 'refresh');

    await waitFor(() => {
      expect(synced).toEqual([undefined]);
    });
  });
});
