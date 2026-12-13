import { createDemoMailClient } from '@relay/client/demo';
import { runningActionOf } from '@relay/client/mobile';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  currentRouteName,
  stackRouteNames,
  stackRoutes,
} from '../../../../test/support/composer-driver';
import {
  demoClientWith,
  LONG_THREAD_SUBJECT,
  NEWSLETTER_SUBJECT,
  threadIdOf,
} from '../../../../test/support/demo-threads';
import { findRowFor, queryRowFor } from '../../../../test/support/inbox-driver';
import { withRealtimeFeed } from '../../../../test/support/realtime-feed';
import { renderApp } from '../../../../test/support/render-app';
import {
  barButton,
  countingActions,
  holdAccounts,
  holdMarkRead,
  makeOwnOnly,
  offeredActions,
  openThreadFromList,
  pushThread,
  renderThreadStack,
} from '../../../../test/support/thread-actions-driver';
import { rootNavigation } from '../../../navigation/root-navigation';
import { resetComposerSessions, useComposerSessions } from '../../compose/composer-sessions';
import { toastAction } from '../../../../test/support/toast-driver';

const HOUR_MS = 3_600_000;

afterEach(() => {
  resetComposerSessions();
});

describe('thread action bar', () => {
  it('offers done, remind, trash and reply in the inbox', async () => {
    await openThreadFromList(createDemoMailClient(), NEWSLETTER_SUBJECT);

    expect(offeredActions()).toEqual(['Hotovo', 'Pripomenúť', 'Do koša', 'Odpovedať']);
  });

  it('offers return and reply for a reminder, and trash too for a done thread', async () => {
    const client = createDemoMailClient();
    const reminded = await threadIdOf(client, NEWSLETTER_SUBJECT);
    const done = await threadIdOf(client, LONG_THREAD_SUBJECT);
    expect(reminded).not.toBeNull();
    expect(done).not.toBeNull();
    if (reminded === null || done === null) {
      return;
    }
    const at = new Date(Date.now() + 5 * HOUR_MS).toISOString();
    await client.applyThreadAction(reminded, { type: 'remind', at });
    await client.applyThreadAction(done, { type: 'done' });
    await renderApp(client);
    await screen.findByRole('button', { name: 'Nový mail' });

    await pushThread(reminded, NEWSLETTER_SUBJECT);
    expect(offeredActions()).toEqual(['Vrátiť do Doručenej pošty', 'Odpovedať']);
    expect(barButton('Vrátiť do Doručenej pošty')).toHaveTextContent('Vrátiť');

    await fireEvent.press(screen.getByRole('button', { name: 'Späť' }));
    await pushThread(done, LONG_THREAD_SUBJECT);
    expect(offeredActions()).toEqual(['Vrátiť do Doručenej pošty', 'Do koša', 'Odpovedať']);
  });

  it('offers only reply for a thread of own messages', async () => {
    const client = demoClientWith((state) => {
      makeOwnOnly(state, NEWSLETTER_SUBJECT);
    });

    await openThreadFromList(client, NEWSLETTER_SUBJECT);

    expect(offeredActions()).toEqual(['Odpovedať']);
  });

  it('marks done, returns to the list and offers Späť', async () => {
    const client = createDemoMailClient();
    const threadId = await threadIdOf(client, NEWSLETTER_SUBJECT);
    await openThreadFromList(client, NEWSLETTER_SUBJECT);

    await fireEvent.press(screen.getByRole('button', { name: 'Hotovo' }));

    await waitFor(() => {
      expect(currentRouteName()).toBe('Mail');
    });
    expect(await screen.findByText('Hotovo')).toBeTruthy();
    await waitFor(() => {
      expect(queryRowFor(NEWSLETTER_SUBJECT)).toBeNull();
    });
    expect(threadId === null ? null : (await client.getThread(threadId)).thread.state).toBe('done');

    await fireEvent.press(toastAction('Späť'));

    expect(await findRowFor(NEWSLETTER_SUBJECT)).toBeTruthy();
    const restored = threadId === null ? null : (await client.getThread(threadId)).thread;
    expect(restored?.state).toBe('inbox');
    expect(restored?.unread).toBe(false);
  });

  it('keeps a just read thread read when Späť follows a pending markRead', async () => {
    const base = createDemoMailClient();
    const { items } = await base.listThreads({ view: 'inbox', limit: 200 });
    const thread = items.find(({ unread }) => unread);
    expect(thread).toBeDefined();
    if (thread === undefined) {
      return;
    }
    const held = holdMarkRead(base);
    const feed = withRealtimeFeed(held.client);
    await openThreadFromList(feed.client, thread.subject);
    await waitFor(() => {
      expect(held.requested()).toBe(true);
    });
    await feed.emit({
      type: 'thread.upserted',
      at: new Date().toISOString(),
      data: { thread: { ...thread, unread: true } },
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Hotovo' }));
    expect(await screen.findByText('Hotovo')).toBeTruthy();
    await act(() => {
      held.release();
    });
    await waitFor(async () => {
      expect((await base.getThread(thread.id)).thread.state).toBe('done');
    });
    await fireEvent.press(toastAction('Späť'));

    await waitFor(() => {
      expect(runningActionOf(feed.client, thread.id)).toBeNull();
    });
    expect((await base.getThread(thread.id)).thread.state).toBe('inbox');
    expect(held.applied()).not.toContain('markUnread');
    expect((await base.getThread(thread.id)).thread.unread).toBe(false);
  });

  it('acts once on a double tap', async () => {
    const counted = countingActions(createDemoMailClient());
    await openThreadFromList(counted.client, NEWSLETTER_SUBJECT);

    const reply = screen.getByRole('button', { name: 'Odpovedať' });
    await fireEvent.press(reply);
    await fireEvent.press(reply);
    await screen.findByRole('header', { name: 'Odpoveď' });

    expect(useComposerSessions.getState().opened).toBe(1);
    expect(Object.keys(useComposerSessions.getState().sessions)).toHaveLength(1);
    expect(stackRouteNames()).toEqual(['Main', 'Thread', 'Compose']);

    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));
    await waitFor(() => {
      expect(currentRouteName()).toBe('Thread');
    });
    const done = screen.getByRole('button', { name: 'Hotovo' });
    await fireEvent.press(done);
    await fireEvent.press(done);

    await waitFor(() => {
      expect(stackRouteNames()).toEqual(['Main']);
    });
    expect(await screen.findByText('Hotovo')).toBeTruthy();
    expect(counted.applied('done')).toBe(1);
  });

  it('waits for the accounts before it offers actions', async () => {
    const client = createDemoMailClient();
    const threadId = await threadIdOf(client, NEWSLETTER_SUBJECT);
    expect(threadId).not.toBeNull();
    if (threadId === null) {
      return;
    }
    const held = holdAccounts(client);

    await renderThreadStack(held.client, threadId);

    await screen.findByRole('header', { name: NEWSLETTER_SUBJECT });
    expect(offeredActions()).toEqual([]);

    await act(() => {
      held.release();
    });

    await waitFor(() => {
      expect(offeredActions()).toEqual(['Hotovo', 'Pripomenúť', 'Do koša', 'Odpovedať']);
    });
  });

  it('opens the reminder sheet from Pripomenúť and stays in the thread', async () => {
    const client = createDemoMailClient();
    const threadId = await threadIdOf(client, NEWSLETTER_SUBJECT);
    expect(threadId).not.toBeNull();
    if (threadId === null) {
      return;
    }
    await renderThreadStack(client, threadId);
    await screen.findByRole('header', { name: NEWSLETTER_SUBJECT });

    await fireEvent.press(await screen.findByRole('button', { name: 'Pripomenúť' }));

    expect(await screen.findByText(`reminder ${threadId} from thread`)).toBeTruthy();
    expect(stackRoutes().at(-1)?.params).toEqual({ threadId, from: 'thread' });
    expect(stackRouteNames()).toEqual(['Thread', 'Reminder']);
    expect((await client.getThread(threadId)).thread.state).toBe('inbox');
  });

  it('opens the reply composer from Odpovedať', async () => {
    const client = createDemoMailClient();
    const threadId = await threadIdOf(client, NEWSLETTER_SUBJECT);
    await openThreadFromList(client, NEWSLETTER_SUBJECT);

    await fireEvent.press(screen.getByRole('button', { name: 'Odpovedať' }));

    await screen.findByRole('header', { name: 'Odpoveď' });
    const [session] = Object.values(useComposerSessions.getState().sessions);
    expect(session?.thread).toEqual({ threadId, origin: 'mail' });
    expect(stackRouteNames()).toEqual(['Main', 'Thread', 'Compose']);

    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));

    await waitFor(() => {
      expect(currentRouteName()).toBe('Thread');
    });
    expect(barButton('Odpovedať')).toBeEnabled();
  });

  it('keeps the thread origin for the reply', async () => {
    const client = createDemoMailClient();
    const threadId = await threadIdOf(client, NEWSLETTER_SUBJECT);
    expect(threadId).not.toBeNull();
    if (threadId === null) {
      return;
    }
    await renderApp(client);
    await screen.findByRole('button', { name: 'Nový mail' });
    await act(() => {
      rootNavigation.navigate('Thread', { threadId, origin: 'search' });
    });
    await screen.findByRole('header', { name: NEWSLETTER_SUBJECT });

    await fireEvent.press(screen.getByRole('button', { name: 'Odpovedať' }));

    await screen.findByRole('header', { name: 'Odpoveď' });
    const [session] = Object.values(useComposerSessions.getState().sessions);
    expect(session?.thread).toEqual({ threadId, origin: 'search' });
  });
});
