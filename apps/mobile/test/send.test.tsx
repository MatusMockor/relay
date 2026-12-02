import type { MailAccount } from '@relay/shared';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient } from './support/action-client';
import {
  advance,
  fillNewMail,
  openReply,
  queryEditor,
  renderCompose,
  renderReply,
  send,
  SENT_TOAST,
  toastText,
  UNDO_MS,
  values,
  write,
} from './support/composer';
import { tap } from './support/mail-list';
import { renderWrittenMail } from './support/render-app';
import { findInbox, layer } from './support/thread-screen';
import { OPEN, toastTexts, UNDO, undoButtons } from './support/toasts';

const idsIn = async (
  { listThreads }: Pick<ReturnType<typeof actionClient>['base'], 'listThreads'>,
  view: 'archive' | 'done' | 'sent' | 'inbox' | 'reminders',
) => (await listThreads({ view, limit: 200 })).items.map(({ id }) => id);

describe('sending', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends once on a double tap', async () => {
    const { sent } = await renderCompose();
    fillNewMail();
    const button = screen.getByRole('button', { name: 'Odoslať' });
    vi.useFakeTimers();
    act(() => {
      button.click();
      button.click();
    });
    expect(queryEditor()).toBeNull();
    expect(sent).toEqual([]);
    await advance(UNDO_MS);
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
  });

  it('says that nothing was really sent', async () => {
    const { base, sent, drafts } = await renderCompose();
    const before = await idsIn(base, 'sent');
    fillNewMail();
    vi.useFakeTimers();
    send();
    expect(toastText()).toBe(SENT_TOAST);
    expect(screen.getByRole('button', { name: UNDO })).toBeDefined();
    await advance(UNDO_MS - 1);
    expect(sent).toEqual([]);
    expect(screen.getByRole('button', { name: UNDO })).toBeDefined();
    await advance(1);
    expect(sent).toHaveLength(1);
    expect(toastText()).toBeNull();
    expect(await idsIn(base, 'sent')).toHaveLength(before.length + 1);
    expect(drafts()[0]).toMatchObject({ subject: 'Víkend', body: 'Ahoj, prídeš?' });
    vi.useRealTimers();
    act(() => {
      useMobileUi.getState().selectView('sent');
    });
    expect(await screen.findByRole('button', { name: /Jana|a@b\.sk/ })).toBeDefined();
  });

  it('restores the text on undo', async () => {
    const { accounts, sent } = await renderCompose();
    const other = accounts.find(({ isPrimary }) => !isPrimary) as MailAccount;
    act(() => {
      useMobileUi.getState().selectScope(other.id);
    });
    fillNewMail();
    const before = values();
    expect(before).toMatchObject({
      sender: expect.stringContaining(other.email) as string,
      chips: ['a@b.sk'],
      recipientText: 'Jana <jana@b.sk>',
    });
    vi.useFakeTimers();
    send();
    await advance(UNDO_MS - 1);
    tap(UNDO);
    expect(values()).toEqual(before);
    expect(toastText()).toBeNull();
    await advance(UNDO_MS);
    expect(sent).toEqual([]);
    tap('Zavrieť');
    expect(screen.getByRole('alertdialog')).toBeDefined();
    tap('Pokračovať v písaní');
    send();
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
  });

  describe('archives a reply after the undo time', () => {
    it('moves an inbox thread to Archív and Odoslané, not to Hotovo', async () => {
      const { thread } = await findInbox(actionClient(), () => true);
      const { base, calls, drafts, detail } = await renderReply(thread.id);
      openReply();
      write('Text', 'Pozriem sa na to');
      vi.useFakeTimers();
      send();
      await advance(UNDO_MS - 1);
      expect(calls.map(({ action }) => action.type)).not.toContain('archive');
      await advance(1);
      expect(calls.filter(({ action }) => action.type === 'archive')).toEqual([
        { threadId: thread.id, action: { type: 'archive' } },
      ]);
      expect(drafts()).toMatchObject([
        { inReplyToThreadId: thread.id, inReplyToMessageId: detail.messages.at(-1)?.id },
      ]);
      expect(toastText()).toBeNull();
      expect(await idsIn(base, 'archive')).toContain(thread.id);
      expect(await idsIn(base, 'sent')).toContain(thread.id);
      expect(await idsIn(base, 'done')).not.toContain(thread.id);
      expect(await idsIn(base, 'inbox')).not.toContain(thread.id);
    });

    it('clears the reminder of a reminder thread', async () => {
      const [reminder] = (await actionClient().base.listThreads({ view: 'reminders' })).items;
      expect(reminder?.remindAt).not.toBeNull();
      const { base, detail } = await renderReply(reminder?.id ?? ('' as never));
      expect(detail.thread.state).toBe('reminder');
      openReply();
      write('Text', 'Pozriem sa na to');
      vi.useFakeTimers();
      send();
      await advance(UNDO_MS);
      const { thread } = await base.getThread(detail.thread.id);
      expect(thread).toMatchObject({ state: 'done', remindAt: null });
      expect(await idsIn(base, 'archive')).toContain(thread.id);
      expect(await idsIn(base, 'reminders')).not.toContain(thread.id);
    });

    it('archives nothing for new mail', async () => {
      const { calls, sent } = await renderCompose();
      fillNewMail();
      vi.useFakeTimers();
      send();
      await advance(UNDO_MS);
      expect(sent).toHaveLength(1);
      expect(calls).toEqual([]);
    });
  });

  it('does not lose text when sending fails', async () => {
    const { thread } = await findInbox(actionClient(), () => true);
    const { base, calls, sent } = await renderReply(thread.id, {
      origin: 'search',
      onSend: () => Promise.reject(new Error('Server neodpovedá')),
    });
    openReply();
    write('Komu', 'zle');
    write('Komu', 'Jana <jana@b.sk>');
    write('Text', 'Pozriem sa na to');
    const before = values();
    vi.useFakeTimers();
    send();
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
    expect(toastText()).toBe('Odoslanie zlyhalo: Server neodpovedá');
    tap(OPEN);
    expect(values()).toEqual(before);
    expect(useMobileUi.getState()).toMatchObject({
      tab: 'search',
      opened: { threadId: thread.id, origin: 'search' },
    });
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
    expect(calls.map(({ action }) => action.type)).not.toContain('archive');
    expect((await base.getThread(thread.id)).thread.state).toBe('inbox');
  });

  it('sends pending mail when the app goes to the background', async () => {
    const { sent, background } = await renderWrittenMail();
    send();
    const [undo] = undoButtons();
    expect(undo).toBeDefined();
    await background();
    expect(toastTexts()).toEqual([]);
    expect(sent).toHaveLength(1);
    act(() => {
      undo?.click();
    });
    expect(queryEditor()).toBeNull();
    await background();
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Neodoslaný mail/ })).toBeNull();
  });

  it('offers Odpovedať only when it works', async () => {
    const { thread } = await findInbox(actionClient(), () => true);
    const { base } = await renderReply(thread.id);
    const reply = () => screen.queryByRole('button', { name: 'Odpovedať' });
    expect(reply()?.className).toBe('reply');
    const [primary] = await base.listAccounts();
    const mailTo = { name: 'Jana', email: 'jana@b.sk' };
    const response = await base.send({
      source: 'inline',
      draft: {
        accountId: primary?.id ?? ('' as never),
        to: [mailTo],
        cc: [],
        bcc: [],
        subject: 'Len odo mňa',
        body: 'Ahoj',
        inReplyToThreadId: null,
        inReplyToMessageId: null,
        attachments: [],
      },
    });
    const ownId = response.status === 'sent' ? response.threadId : null;
    expect(ownId).not.toBeNull();
    act(() => {
      useMobileUi.getState().openThread(ownId ?? thread.id, 'mail');
    });
    await screen.findByRole('heading', { name: 'Len odo mňa' });
    expect(
      [...layer().querySelectorAll('.m-thread-actions button')].map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(['Odpovedať']);
    openReply();
    expect(values()).toMatchObject({ chips: ['Jana'], subject: 'Re: Len odo mňa' });
    tap('Zavrieť');
    act(() => {
      useMobileUi.getState().openThread(thread.id, 'mail');
    });
    await waitFor(() => {
      expect(layer().textContent).toContain('Hotovo');
    });
    await act(async () => {
      await base.applyThreadAction(thread.id, { type: 'trash' });
    });
    await waitFor(() => {
      expect(reply()).toBeNull();
    });
    expect(queryEditor()).toBeNull();
  });
});
