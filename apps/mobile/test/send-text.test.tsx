import { buildReplyDraft, sendQueue } from '@relay/client';
import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionClient } from './support/action-client';
import {
  advance,
  errorOf,
  fillNewMail,
  openReply,
  renderCompose,
  renderReply,
  send,
  UNDO_MS,
  UNSENT,
  values,
  write,
} from './support/composer';
import { tap } from './support/mail-list';
import { findInbox } from './support/thread-screen';
import { OPEN, UNDO } from './support/toasts';

const EXACT = '\n    const a = 1;\n      const b = 2;\n\n\t \n';

describe('exact text', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends new mail exactly as it was written', async () => {
    const { base, drafts } = await renderCompose();
    const before = (await base.listThreads({ view: 'sent', limit: 200 })).items;
    fillNewMail('Kód', EXACT);
    send();
    await act(() => sendQueue.flushAll());
    expect(drafts().map(({ body }) => body)).toEqual([EXACT]);
    const after = (await base.listThreads({ view: 'sent', limit: 200 })).items;
    const added = after.filter(({ id }) => before.every((thread) => thread.id !== id));
    expect(added).toHaveLength(1);
    const [thread] = added;
    const detail = thread === undefined ? null : await base.getThread(thread.id);
    expect(detail?.messages.map(({ textBody }) => textBody)).toEqual([EXACT]);
  });

  it('sends a reply with the text of the shared rule', async () => {
    const { thread } = await findInbox(actionClient(), () => true);
    const { base, drafts, detail } = await renderReply(thread.id);
    const accounts = await base.listAccounts();
    const account = accounts.find(({ id }) => id === detail.thread.accountId);
    expect(account).toBeDefined();
    openReply();
    write('Text', EXACT);
    send();
    await act(() => sendQueue.flushAll());
    const expected =
      account === undefined ? null : buildReplyDraft(detail, EXACT, account, accounts);
    expect(expected?.body).toBe(EXACT.trim());
    expect(drafts()).toEqual([expected]);
  });

  it.each(['\n \t', ''])('sends an empty text: %j', async (body) => {
    const { drafts } = await renderCompose();
    fillNewMail('Prázdny', body);
    send();
    await act(() => sendQueue.flushAll());
    expect(drafts().map(({ subject, body: text }) => ({ subject, text }))).toEqual([
      { subject: 'Prázdny', text: body },
    ]);
  });

  it.each([' \t', ''])('rejects an empty subject: %j', async (subject) => {
    const { sent } = await renderCompose();
    fillNewMail(subject, 'Ahoj');
    tap('Odoslať');
    expect(errorOf('Predmet')).toBe('Doplň predmet správy');
    expect(values().subject).toBe(subject);
    await act(() => sendQueue.flushAll());
    expect(sent).toEqual([]);
  });

  it('restores the exact text of new mail after Späť and after a failure', async () => {
    const { drafts } = await renderCompose({ onSend: () => Promise.reject(new Error('Nejde')) });
    fillNewMail('  Kód  ', EXACT);
    const before = values();
    vi.useFakeTimers();
    send();
    tap(UNDO);
    expect(values()).toEqual(before);
    expect(values()).toMatchObject({ subject: '  Kód  ', body: EXACT });
    send();
    await advance(UNDO_MS);
    expect(drafts().map(({ body }) => body)).toEqual([EXACT]);
    tap(OPEN);
    expect(values()).toEqual(before);
  });

  it('restores the exact text of a reply after Späť and from its entry', async () => {
    const { thread } = await findInbox(actionClient(), () => true);
    const { drafts } = await renderReply(thread.id, {
      onSend: () => Promise.reject(new Error('Nejde')),
    });
    openReply();
    write('Text', EXACT);
    const before = values();
    vi.useFakeTimers();
    send();
    tap(UNDO);
    expect(values()).toEqual(before);
    send();
    await advance(UNDO_MS * 3);
    expect(drafts().map(({ body }) => body)).toEqual([EXACT.trim()]);
    act(() => {
      screen.getByRole('button', UNSENT).click();
    });
    expect(values()).toEqual(before);
    expect(values().body).toBe(EXACT);
  });
});
