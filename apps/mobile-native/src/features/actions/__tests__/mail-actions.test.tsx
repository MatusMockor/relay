import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { ThreadState, ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { renderWithClient, testServices } from '../../../../test/support/render-app';
import { ToastHost } from '../../../ui/ToastHost';
import { appToasts } from '../../../ui/toasts';
import { useAppMailActions } from '../use-app-mail-actions';

const HOUR_MS = 3_600_000;
const REMINDER_PASSED = 'Čas pripomienky už uplynul, mail zostal v Doručenej pošte';

interface HarnessProps {
  readonly thread: ThreadSummary;
  readonly remindAt: Date;
}

function ActionHarness({ thread, remindAt }: HarnessProps) {
  const actions = useAppMailActions();
  return (
    <>
      <Pressable
        testID="act-done"
        onPress={() => {
          actions.done(thread);
        }}
      >
        <Text>done</Text>
      </Pressable>
      <Pressable
        testID="act-remind"
        onPress={() => {
          actions.remind(thread, remindAt);
        }}
      >
        <Text>remind</Text>
      </Pressable>
      <Pressable
        testID="act-return"
        onPress={() => {
          actions.returnToInbox(thread);
        }}
      >
        <Text>return</Text>
      </Pressable>
      <ToastHost store={appToasts} />
    </>
  );
}

const unreadInboxThread = async (client: MailClient): Promise<ThreadSummary | undefined> => {
  const { items } = await client.listThreads({ view: 'inbox', limit: 200 });
  const thread = items.find(({ unread }) => unread);
  expect(thread).toBeDefined();
  return thread;
};

const summaryOf = async (client: MailClient, thread: ThreadSummary): Promise<ThreadSummary> =>
  (await client.getThread(thread.id)).thread;

const expectState = async (
  client: MailClient,
  thread: ThreadSummary,
  state: ThreadState,
  unread?: boolean,
): Promise<void> => {
  await waitFor(async () => {
    const current = await summaryOf(client, thread);
    expect(current.state).toBe(state);
    expect(unread === undefined || current.unread === unread).toBe(true);
  });
};

const settle = (): Promise<void> =>
  act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      }),
  );

describe('useAppMailActions', () => {
  it('marks done and restores an unread thread on Späť', async () => {
    const client = createDemoMailClient();
    const thread = await unreadInboxThread(client);
    if (thread === undefined) {
      return;
    }
    await renderWithClient(
      client,
      <ActionHarness thread={thread} remindAt={new Date(Date.now() + HOUR_MS)} />,
    );

    await fireEvent.press(screen.getByTestId('act-done'));

    expect(await screen.findByText('Hotovo')).toBeTruthy();
    await expectState(client, thread, 'done');
    const { items } = await client.listThreads({ view: 'inbox', limit: 200 });
    expect(items.some(({ id }) => id === thread.id)).toBe(false);

    await fireEvent.press(screen.getByRole('button', { name: 'Späť' }));

    await expectState(client, thread, 'inbox', true);
    expect(screen.queryByText('Hotovo')).toBeNull();
  });

  it('undoes once and only the newest action', async () => {
    const client = createDemoMailClient();
    const thread = await unreadInboxThread(client);
    if (thread === undefined) {
      return;
    }
    await renderWithClient(
      client,
      <ActionHarness thread={thread} remindAt={new Date(Date.now() + 2 * HOUR_MS)} />,
    );

    await fireEvent.press(screen.getByTestId('act-done'));
    expect(await screen.findByText('Hotovo')).toBeTruthy();
    const firstUndo = appToasts.toasts().find(({ message }) => message === 'Hotovo')?.action;
    expect(firstUndo).toBeDefined();
    await expectState(client, thread, 'done');

    await fireEvent.press(screen.getByTestId('act-remind'));
    expect(await screen.findByText(/^Pripomenie sa /)).toBeTruthy();
    await expectState(client, thread, 'reminder');

    await act(() => {
      firstUndo?.run();
    });
    await settle();

    await expectState(client, thread, 'reminder');

    await fireEvent.press(screen.getByRole('button', { name: 'Späť' }));

    await expectState(client, thread, 'inbox', true);
  });

  it('offers no Späť for a reminder whose time has passed', async () => {
    const client = createDemoMailClient();
    const inbox = await unreadInboxThread(client);
    if (inbox === undefined) {
      return;
    }
    const remindAt = new Date(Date.now() + HOUR_MS);
    await client.applyThreadAction(inbox.id, { type: 'remind', at: remindAt.toISOString() });
    const thread = await summaryOf(client, inbox);
    expect(thread.state).toBe('reminder');
    let clock = new Date();
    await renderWithClient(client, <ActionHarness thread={thread} remindAt={remindAt} />, {
      ...testServices(client),
      now: () => clock,
    });

    await fireEvent.press(screen.getByTestId('act-return'));
    expect(await screen.findByText('Vrátené do Doručenej pošty')).toBeTruthy();
    await expectState(client, thread, 'inbox');

    clock = new Date(remindAt.getTime() + HOUR_MS);
    await fireEvent.press(screen.getByRole('button', { name: 'Späť' }));

    expect(await screen.findByText(REMINDER_PASSED)).toBeTruthy();
    await settle();
    await expectState(client, thread, 'inbox');
  });
});
