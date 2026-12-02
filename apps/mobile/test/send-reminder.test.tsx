import type { ThreadSummary } from '@relay/shared';
import { act, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actionClient } from './support/action-client';
import { advance, UNDO_MS } from './support/composer';
import { hold } from './support/list-clients';
import { subjectOf } from './support/mail-list';
import {
  inboxThread,
  NEXT_WEEK,
  pick,
  remindFromRow,
  sendReply,
  waitingFor,
} from './support/reply-reminder';
import { stubRowWidth } from './support/swipe';
import { layer, openThread } from './support/thread-screen';
import { undo } from './support/toasts';

const NOW = new Date(2026, 10, 30, 10, 15);
const now = (): Date => NOW;

const remindedThread = async (): Promise<ThreadSummary> => {
  const [thread] = (await actionClient({ now }).base.listThreads({ view: 'reminders' })).items;
  expect(thread).toMatchObject({ state: 'reminder' });
  expect(thread?.remindAt).not.toBeNull();
  return thread as ThreadSummary;
};

const tapInThread = (name: string): void => {
  fireEvent.click(within(layer()).getByRole('button', { name }));
};

describe('a reminder and a waiting reply', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('keeps a reminder set after the reply was queued', async () => {
    const thread = await inboxThread({ now });
    const { base, types, stored, replies } = await sendReply(thread, { now });
    remindFromRow(thread);
    await advance(100);
    const { remindAt } = await stored();
    expect(remindAt).not.toBeNull();
    await advance(UNDO_MS);
    expect(await replies()).toHaveLength(1);
    expect(await stored()).toMatchObject({ state: 'reminder', remindAt });
    expect(types()).toEqual(['remind']);
    const reminders = (await base.listThreads({ view: 'reminders' })).items;
    expect(reminders.map(({ id }) => id)).toContain(thread.id);
  });

  it('keeps the reminder when the app goes to the background', async () => {
    const { sendQueue } = await import('@relay/client');
    const thread = await inboxThread({ now });
    const { types, stored, replies } = await sendReply(thread, { now });
    remindFromRow(thread);
    await act(() => sendQueue.flushAll());
    expect(await replies()).toHaveLength(1);
    expect(await stored()).toMatchObject({ state: 'reminder' });
    expect(types()).toEqual(['remind']);
  });

  it('clears a reminder that was already set', async () => {
    const thread = await remindedThread();
    const { types, stored, replies } = await sendReply(thread, { now });
    await advance(UNDO_MS + 100);
    expect(await replies()).toHaveLength(1);
    expect(await stored()).toMatchObject({ state: 'done', remindAt: null });
    expect(types()).toContain('archive');
  });

  it('keeps a reminder that was changed after the reply was queued', async () => {
    const thread = await remindedThread();
    const { types, stored } = await sendReply(thread, { now });
    openThread(thread.id);
    tapInThread('Vrátiť do Doručenej pošty');
    await advance(400);
    openThread(thread.id);
    tapInThread('Pripomenúť');
    pick(NEXT_WEEK);
    await advance(100);
    const { remindAt } = await stored();
    expect(remindAt).not.toBe(thread.remindAt);
    await advance(UNDO_MS);
    expect(await stored()).toMatchObject({ state: 'reminder', remindAt });
    expect(types()).not.toContain('archive');
  });

  it('keeps a reminder that was cancelled and set to the same time again', async () => {
    const thread = await remindedThread();
    const { types, stored } = await sendReply(thread, { now });
    openThread(thread.id);
    tapInThread('Vrátiť do Doručenej pošty');
    await advance(100);
    expect(await stored()).toMatchObject({ state: 'inbox' });
    undo(subjectOf(thread));
    await advance(100);
    expect(await stored()).toMatchObject({ state: 'reminder', remindAt: thread.remindAt });
    await advance(UNDO_MS);
    expect(types()).toEqual(['cancelReminder', 'remind']);
    expect(await stored()).toMatchObject({ state: 'reminder', remindAt: thread.remindAt });
  });

  it('archives after a reminder that was set and undone', async () => {
    const thread = await inboxThread({ now });
    const { types, stored } = await sendReply(thread, { now });
    remindFromRow(thread);
    await advance(100);
    undo(subjectOf(thread));
    await advance(UNDO_MS);
    expect(types()).toEqual(['remind', 'cancelReminder', 'archive']);
    expect(await stored()).toMatchObject({ state: 'done', remindAt: null });
  });

  it('waits for an undo that is still running, then archives', async () => {
    const gate = hold();
    const thread = await inboxThread({ now });
    const { types, stored, sent } = await sendReply(thread, {
      now,
      intercept: waitingFor('cancelReminder', gate.released),
    });
    remindFromRow(thread);
    await advance(100);
    undo(subjectOf(thread));
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
    expect(types()).toEqual(['remind', 'cancelReminder']);
    gate.release();
    await advance(100);
    expect(types()).toEqual(['remind', 'cancelReminder', 'archive']);
    expect(await stored()).toMatchObject({ state: 'done', remindAt: null });
  });

  it('waits for a slow reminder and keeps it', async () => {
    const gate = hold();
    const thread = await inboxThread({ now });
    const { types, stored, sent } = await sendReply(thread, {
      now,
      intercept: waitingFor('remind', gate.released),
    });
    remindFromRow(thread);
    await advance(UNDO_MS + 100);
    expect(sent).toHaveLength(1);
    expect(await stored()).toMatchObject({ state: 'inbox' });
    expect(types()).toEqual(['remind']);
    gate.release();
    await advance(100);
    expect(await stored()).toMatchObject({ state: 'reminder' });
    expect(types()).toEqual(['remind']);
  });

  it('archives after a slow reminder that fails', async () => {
    const gate = hold();
    const thread = await inboxThread({ now });
    const { types, stored, sent } = await sendReply(thread, {
      now,
      intercept: waitingFor('remind', gate.released, 'Pripomienka zlyhala'),
    });
    remindFromRow(thread);
    await advance(UNDO_MS + 100);
    expect(sent).toHaveLength(1);
    expect(types()).toEqual(['remind']);
    gate.release();
    await advance(100);
    expect(types()).toEqual(['remind', 'archive']);
    expect(await stored()).toMatchObject({ state: 'done', remindAt: null });
  });
});
