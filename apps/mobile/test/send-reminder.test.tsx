import type { ThreadAction, ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actionClient, type ActionClientOptions } from './support/action-client';
import {
  advance,
  openReply,
  renderReply,
  send,
  type SendOptions,
  UNDO_MS,
  write,
} from './support/composer';
import { hold } from './support/list-clients';
import { subjectOf } from './support/mail-list';
import { rowAction, rowOf, stubRowWidth } from './support/swipe';
import { findInbox, layer, openThread, type ThreadOptions } from './support/thread-screen';
import { undo } from './support/toasts';

const TEXT = 'Pozriem sa na to zajtra';
const TOMORROW = /^Zajtra ráno/;
const NEXT_WEEK = /^Budúci týždeň/;

const pick = (preset: RegExp): void => {
  const sheet = screen.getByRole('dialog', { name: 'Pripomenúť' });
  fireEvent.click(within(sheet).getByRole('button', { name: preset }));
};

const remindFromRow = (thread: ThreadSummary): void => {
  fireEvent.click(rowAction('Pripomenúť', rowOf(thread)));
  pick(TOMORROW);
};

const inboxThread = async (): Promise<ThreadSummary> =>
  (await findInbox(actionClient(), ({ thread }) => !thread.unread)).thread;

const remindedThread = async (): Promise<ThreadSummary> => {
  const [thread] = (await actionClient().base.listThreads({ view: 'reminders' })).items;
  expect(thread).toMatchObject({ state: 'reminder' });
  expect(thread?.remindAt).not.toBeNull();
  return thread as ThreadSummary;
};

const tapInThread = (name: string): void => {
  fireEvent.click(within(layer()).getByRole('button', { name }));
};

const sendReply = async (
  thread: ThreadSummary,
  options: SendOptions & ThreadOptions & ActionClientOptions = {},
) => {
  const rendered = await renderReply(thread.id, options);
  const stored = async () => structuredClone((await rendered.base.getThread(thread.id)).thread);
  const replies = async () =>
    (await rendered.base.getThread(thread.id)).messages.filter(({ textBody }) => textBody === TEXT);
  openReply();
  write('Text', TEXT);
  vi.useFakeTimers();
  send();
  return { ...rendered, stored, replies };
};

const waitingFor =
  (type: ThreadAction['type'], released: Promise<void>, error?: string) =>
  async (action: ThreadAction): Promise<void> => {
    if (action.type !== type) {
      return;
    }
    await released;
    await (error === undefined ? Promise.resolve() : Promise.reject(new Error(error)));
  };

describe('a reminder and a waiting reply', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('keeps a reminder set after the reply was queued', async () => {
    const thread = await inboxThread();
    const { base, types, stored, replies } = await sendReply(thread);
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
    const thread = await inboxThread();
    const { types, stored, replies } = await sendReply(thread);
    remindFromRow(thread);
    await act(() => sendQueue.flushAll());
    expect(await replies()).toHaveLength(1);
    expect(await stored()).toMatchObject({ state: 'reminder' });
    expect(types()).toEqual(['remind']);
  });

  it('clears a reminder that was already set', async () => {
    const thread = await remindedThread();
    const { types, stored, replies } = await sendReply(thread);
    await advance(UNDO_MS + 100);
    expect(await replies()).toHaveLength(1);
    expect(await stored()).toMatchObject({ state: 'done', remindAt: null });
    expect(types()).toContain('archive');
  });

  it('keeps a reminder that was changed after the reply was queued', async () => {
    const thread = await remindedThread();
    const { types, stored } = await sendReply(thread);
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

  it('archives after a reminder that was set and undone', async () => {
    const thread = await inboxThread();
    const { types, stored } = await sendReply(thread);
    remindFromRow(thread);
    await advance(100);
    undo(subjectOf(thread));
    await advance(UNDO_MS);
    expect(types()).toEqual(['remind', 'cancelReminder', 'archive']);
    expect(await stored()).toMatchObject({ state: 'done', remindAt: null });
  });

  it('waits for an undo that is still running, then archives', async () => {
    const gate = hold();
    const thread = await inboxThread();
    const { types, stored, sent } = await sendReply(thread, {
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
    const thread = await inboxThread();
    const { types, stored, sent } = await sendReply(thread, {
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
    const thread = await inboxThread();
    const { types, stored, sent } = await sendReply(thread, {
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

  it('reads again when a reminder starts during the read', async () => {
    const read = hold();
    const remind = hold();
    const reads = { held: false, count: 0 };
    const thread = await inboxThread();
    const { types, stored, sent } = await sendReply(thread, {
      intercept: waitingFor('remind', remind.released),
      wrap: (client) => ({
        ...client,
        getThread: async (id) => {
          const detail = structuredClone(await client.getThread(id));
          if (reads.held) {
            reads.count += 1;
            await read.released;
          }
          return detail;
        },
      }),
    });
    reads.held = true;
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
    expect(reads.count).toBe(1);
    remindFromRow(thread);
    await advance(0);
    read.release();
    await advance(100);
    expect(types()).toEqual(['remind']);
    remind.release();
    await advance(100);
    expect(types()).toEqual(['remind']);
    expect(await stored()).toMatchObject({ state: 'reminder' });
  });

  it('archives when the current thread cannot be read', async () => {
    const thread = await inboxThread();
    const reads = { fail: false };
    const { types, stored, replies } = await sendReply(thread, {
      wrap: (client) => ({
        ...client,
        getThread: (id) =>
          reads.fail ? Promise.reject(new Error('Nejde to')) : client.getThread(id),
      }),
    });
    remindFromRow(thread);
    reads.fail = true;
    await advance(UNDO_MS + 100);
    expect(await replies()).toHaveLength(1);
    expect(types()).toEqual(['remind', 'archive']);
    expect(await stored()).toMatchObject({ state: 'done', remindAt: null });
  });
});
