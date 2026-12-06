import { describeWhen, type MailClient, remindPresets } from '@relay/client';
import type { ThreadId } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { rootNavigation } from '../../../navigation/root-navigation';
import { createDemoMailClient } from '@relay/client/demo';
import { NEWSLETTER_SUBJECT, threadIdOf } from '../../../../test/support/demo-threads';
import { renderApp, testServices } from '../../../../test/support/render-app';

const CLOCK = new Date(2026, 11, 8, 10, 0);

interface Lookup {
  readonly client: MailClient;
  readonly threadId: ThreadId;
}

const withThread = async (
  wrap: (base: MailClient, id: ThreadId) => MailClient,
): Promise<Lookup> => {
  const base = createDemoMailClient();
  const id = await threadIdOf(base, NEWSLETTER_SUBJECT);
  expect(id).not.toBeNull();
  const threadId = id ?? ('' as ThreadId);
  return { client: wrap(base, threadId), threadId };
};

const openSheet = async ({ client, threadId }: Lookup): Promise<void> => {
  await renderApp(client, { ...testServices(client), now: () => CLOCK });
  await waitFor(() => {
    expect(rootNavigation.isReady()).toBe(true);
  });
  await act(() => {
    rootNavigation.navigate('Reminder', { threadId, from: 'list' });
  });
  await screen.findByRole('header', { name: 'Pripomenúť' });
};

const firstChoice = (): { name: string; date: Date } => {
  const [first] = remindPresets(CLOCK);
  expect(first).toBeDefined();
  const date = first?.date ?? CLOCK;
  return { name: `${first?.label ?? ''}, ${describeWhen(date, CLOCK).phrase}`, date };
};

describe('ReminderSheetScreen thread lookup', () => {
  it('offers and applies the reminder for an inbox thread missing from the loaded list', async () => {
    const lookup = await withThread((base, id) => ({
      ...base,
      listThreads: async (params) => {
        const page = await base.listThreads(params);
        return { ...page, items: page.items.filter((thread) => thread.id !== id) };
      },
    }));
    await openSheet(lookup);
    const choice = firstChoice();

    await fireEvent.press(await screen.findByRole('button', { name: choice.name }));

    await waitFor(async () => {
      const { thread } = await lookup.client.getThread(lookup.threadId);
      expect(thread.state === 'reminder' ? thread.remindAt : null).toBe(choice.date.toISOString());
    });
  });

  it('shows a failed first load with a retry instead of closing', async () => {
    const reads = { failing: true };
    const lookup = await withThread((base, id) => ({
      ...base,
      getThread: (threadId) =>
        reads.failing && threadId === id
          ? Promise.reject(new Error('core unavailable'))
          : base.getThread(threadId),
    }));
    await openSheet(lookup);

    expect(await screen.findByText('Mail sa nepodarilo načítať')).toBeTruthy();
    expect(screen.queryByText('core unavailable')).toBeNull();
    reads.failing = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));

    expect(await screen.findByRole('button', { name: firstChoice().name })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Pripomenúť' })).toBeTruthy();
  });
});
