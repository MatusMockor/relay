import { describeWhen, type MailClient, remindPresets } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { subjectWithKeyOf } from '@relay/client/mobile';
import type { ThreadState, ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { renderApp, testServices } from '../../../../test/support/render-app';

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
});
