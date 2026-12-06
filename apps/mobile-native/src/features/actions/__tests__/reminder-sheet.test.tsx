import { describeWhen, type MailClient, remindPresets } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { subjectWithKeyOf } from '@relay/client/mobile';
import type { ThreadState, ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { currentRouteName, stackRouteNames } from '../../../../test/support/composer-driver';
import { NEWSLETTER_SUBJECT, threadIdOf } from '../../../../test/support/demo-threads';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { renderApp, testServices } from '../../../../test/support/render-app';
import { dismissSheet } from '../../../../test/support/swipe-driver';

const tomorrowMorning = (): Date => {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 10, 0);
};

const expectState = async (
  client: MailClient,
  thread: ThreadSummary,
  state: ThreadState,
): Promise<void> => {
  await waitFor(async () => {
    expect((await client.getThread(thread.id)).thread.state).toBe(state);
  });
};

const openReminderSheet = async (
  clock: Date,
): Promise<{ client: MailClient; thread: ThreadSummary | undefined }> => {
  const client = createDemoMailClient();
  const { items } = await client.listThreads({ view: 'inbox', limit: 200 });
  const thread = items[0];
  expect(thread).toBeDefined();
  if (thread === undefined) {
    return { client, thread };
  }
  await renderApp(client, { ...testServices(client), now: () => clock });
  const row = await findRowFor(thread.subject);
  await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'remind' } });
  await screen.findByRole('header', { name: 'Pripomenúť' });
  return { client, thread };
};

const openFromThread = async (
  clock: Date,
): Promise<{ client: MailClient; threadId: ThreadSummary['id'] | null }> => {
  const client = createDemoMailClient();
  const threadId = await threadIdOf(client, NEWSLETTER_SUBJECT);
  expect(threadId).not.toBeNull();
  await renderApp(client, { ...testServices(client), now: () => clock });
  await fireEvent.press(await findRowFor(NEWSLETTER_SUBJECT));
  await screen.findByRole('header', { name: NEWSLETTER_SUBJECT });
  await fireEvent.press(await screen.findByRole('button', { name: 'Pripomenúť' }));
  await screen.findByRole('header', { name: 'Pripomenúť' });
  expect(stackRouteNames()).toEqual(['Inbox', 'Thread', 'Reminder']);
  return { client, threadId };
};

describe('ReminderSheetScreen', () => {
  it('lists the remind presets with spoken times', async () => {
    const clock = tomorrowMorning();
    const { thread } = await openReminderSheet(clock);
    if (thread === undefined) {
      return;
    }
    const presets = remindPresets(clock);
    expect(presets.length).toBeGreaterThan(0);
    expect(screen.getByTestId('reminder-subject')).toHaveTextContent(subjectWithKeyOf(thread));

    presets.forEach(({ label, date }) => {
      const { short, phrase } = describeWhen(date, clock);
      const choice = screen.getByRole('button', { name: `${label}, ${phrase}` });
      expect(within(choice).getByText(label)).toBeTruthy();
      expect(within(choice).getByText(short)).toBeTruthy();
    });
  });

  it('reminds the thread and shows Pripomenie sa ...', async () => {
    const clock = tomorrowMorning();
    const { client, thread } = await openReminderSheet(clock);
    const [first] = remindPresets(clock);
    if (thread === undefined || first === undefined) {
      return;
    }
    const { phrase } = describeWhen(first.date, clock);

    await fireEvent.press(screen.getByRole('button', { name: `${first.label}, ${phrase}` }));

    expect(await screen.findByText(`Pripomenie sa ${phrase}`)).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByRole('header', { name: 'Pripomenúť' })).toBeNull();
    });
    await expectState(client, thread, 'reminder');
    expect((await client.getThread(thread.id)).thread.remindAt).toBe(first.date.toISOString());
  });

  it('closes when the thread leaves the inbox', async () => {
    const { client, thread } = await openReminderSheet(tomorrowMorning());
    if (thread === undefined) {
      return;
    }

    await act(async () => {
      await client.applyThreadAction(thread.id, { type: 'done' });
    });

    await waitFor(() => {
      expect(screen.queryByRole('header', { name: 'Pripomenúť' })).toBeNull();
    });
    expect(screen.getByRole('button', { name: 'Priečinok: Doručená pošta' })).toBeTruthy();
  });

  it('leaves the thread after a pick from the thread', async () => {
    const clock = tomorrowMorning();
    const { client, threadId } = await openFromThread(clock);
    const [first] = remindPresets(clock);
    if (threadId === null || first === undefined) {
      return;
    }
    const { phrase } = describeWhen(first.date, clock);

    await fireEvent.press(screen.getByRole('button', { name: `${first.label}, ${phrase}` }));

    await waitFor(() => {
      expect(currentRouteName()).toBe('Inbox');
    });
    expect(stackRouteNames()).toEqual(['Inbox']);
    expect(await screen.findByText(`Pripomenie sa ${phrase}`)).toBeTruthy();
    await waitFor(async () => {
      expect((await client.getThread(threadId)).thread.state).toBe('reminder');
    });
  });

  it('keeps the thread open when the sheet closes without a choice from the thread', async () => {
    const { client, threadId } = await openFromThread(tomorrowMorning());
    if (threadId === null) {
      return;
    }

    await dismissSheet('Pripomenúť');

    await waitFor(() => {
      expect(currentRouteName()).toBe('Thread');
    });
    expect(stackRouteNames()).toEqual(['Inbox', 'Thread']);
    expect(screen.getByRole('header', { name: NEWSLETTER_SUBJECT })).toBeTruthy();
    expect((await client.getThread(threadId)).thread.state).toBe('inbox');
  });
});
