import { sendQueue } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import type { MailAccount } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MailClient } from '@relay/client';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient } from './support/action-client';
import {
  editor,
  errorOf,
  openNewMail,
  openReply,
  queryEditor,
  renderCompose,
  renderReply,
  send,
  toastText,
  UNSENT,
  values,
  write,
} from './support/composer';
import { hold } from './support/list-clients';
import { tap } from './support/mail-list';
import { renderMobile } from './support/render-mobile';
import { barLabels, findInbox } from './support/thread-screen';
import { OPEN } from './support/toasts';

const personal = demoIds.account('os');

const remove = (base: MailClient, account: Pick<MailAccount, 'id'>) =>
  act(() => base.removeAccount(account.id));

const notice = (): string | null => editor().querySelector('.m-sender-note')?.textContent ?? null;

const pickSender = (account: MailAccount | undefined): void => {
  tap(/^Od /);
  const sheet = screen.getByRole('dialog', { name: 'Od' });
  fireEvent.click(within(sheet).getByRole('button', { name: new RegExp(account?.email ?? '-') }));
};

const only =
  (count: number) =>
  (client: MailClient): MailClient => ({
    ...client,
    listAccounts: async () => (await client.listAccounts()).slice(0, count),
  });

describe('sender', () => {
  it('falls back to the primary account, says so and sends from it', async () => {
    const { base, accounts, drafts } = await renderCompose();
    const [primary, other] = [accounts[0], accounts.find(({ id }) => id === personal)];
    expect(primary?.isPrimary).toBe(true);
    openNewMail();
    pickSender(other);
    write('Komu', 'a@b.sk');
    write('Predmet', 'Víkend');
    write('Text', 'Ahoj');
    expect(notice()).toBeNull();
    await remove(base, { id: personal });
    await waitFor(() => {
      expect(notice()).toBe(
        `Vybraný účet už neexistuje. Mail odíde z účtu ${primary?.displayName ?? ''} (${primary?.email ?? ''}).`,
      );
    });
    expect(editor().querySelector('.m-sender-note')?.getAttribute('role')).toBe('status');
    expect(values().sender).toContain(primary?.email);
    expect(values()).toMatchObject({ recipientText: 'a@b.sk', body: 'Ahoj' });
    send();
    await act(() => sendQueue.flushAll());
    expect(drafts().map(({ accountId }) => accountId)).toEqual([primary?.id]);
  });

  it('is not a change when it fell back by itself, and the notice ends with a choice', async () => {
    const { base, accounts } = await renderCompose();
    act(() => {
      useMobileUi.getState().selectScope(personal);
    });
    openNewMail();
    await remove(base, { id: personal });
    await waitFor(() => {
      expect(notice()).not.toBeNull();
    });
    tap('Zavrieť');
    expect(queryEditor()).toBeNull();
    act(() => {
      const content = { accountId: personal, to: [], cc: [], bcc: [], subject: '', body: '' };
      const start = {
        ...content,
        inReplyToThreadId: null,
        inReplyToMessageId: null,
        attachments: [],
      };
      const initial = { content: start, recipientText: '' };
      useMobileUi.getState().openComposer({ ...initial, initial });
    });
    expect(notice()).not.toBeNull();
    pickSender(accounts.find(({ id }) => id === demoIds.account('fl')));
    expect(notice()).toBeNull();
    tap('Zavrieť');
    expect(screen.getByRole('alertdialog')).toBeDefined();
  });

  it('stays in the editor when the account disappears at the moment of sending', async () => {
    const { base, queryClient, sent } = await renderCompose();
    act(() => {
      useMobileUi.getState().selectScope(personal);
    });
    openNewMail();
    write('Komu', 'a@b.sk');
    write('Predmet', 'Víkend');
    write('Text', 'Ahoj');
    const button = screen.getByRole('button', { name: 'Odoslať' });
    const rest = (await base.listAccounts()).filter(({ id }) => id !== personal);
    act(() => {
      queryClient.setQueryData(['mail', 'accounts'], rest);
      button.click();
    });
    expect(values()).toMatchObject({ recipientText: 'a@b.sk', body: 'Ahoj' });
    await waitFor(() => {
      expect(notice()).not.toBeNull();
    });
    await act(() => sendQueue.flushAll());
    expect(sent).toEqual([]);
    expect(toastText()).toBeNull();
  });

  it('keeps the mail when its account disappears while it waits', async () => {
    const { base, sent } = await renderCompose();
    act(() => {
      useMobileUi.getState().selectScope(personal);
    });
    openNewMail();
    write('Komu', 'a@b.sk');
    write('Predmet', 'Víkend');
    write('Text', 'Ahoj');
    send();
    await act(async () => {
      await base.removeAccount(personal);
      await sendQueue.flushAll();
    });
    expect(sent).toEqual([]);
    expect(toastText()).toBe('Odoslanie zlyhalo: Účet odosielateľa už neexistuje');
    expect(screen.getByRole('button', UNSENT)).toBeDefined();
    tap(OPEN);
    expect(values()).toMatchObject({ recipientText: 'a@b.sk', body: 'Ahoj' });
  });

  it('cannot send without any account and keeps the text', async () => {
    const { base, accounts } = await renderCompose();
    openNewMail();
    write('Text', 'Ahoj');
    for (const account of accounts) {
      await remove(base, account);
    }
    await waitFor(() => {
      expect(notice()).toBe('Nie je účet, z ktorého sa dá mail odoslať.');
    });
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Odoslať' }).disabled).toBe(true);
    expect(values()).toMatchObject({ sender: null, body: 'Ahoj' });
    expect(errorOf('Text')).toBeNull();
    tap('Zavrieť');
    tap('Zahodiť');
    expect(screen.queryByRole('button', { name: 'Napísať mail' })).toBeNull();
  });

  it('is plain text with one account', async () => {
    const { base } = actionClient();
    const [account] = await base.listAccounts();
    renderMobile({ client: only(1)(base) });
    await screen.findByRole('button', { name: 'Napísať mail' });
    openNewMail();
    expect(screen.getByRole('group', { name: 'Od' }).textContent).toContain(account?.email);
    expect(screen.queryByRole('button', { name: /^Od / })).toBeNull();
  });

  it('changes nothing but the account of a reply', async () => {
    const { thread } = await findInbox(
      actionClient(),
      (detail) => detail.thread.accountId === personal,
    );
    const { base, drafts } = await renderReply(thread.id);
    openReply();
    const { title: _title, sender, ...before } = values();
    const primary = (await base.listAccounts()).find(({ isPrimary }) => isPrimary);
    const content = useMobileUi.getState().composer?.content;
    pickSender(primary);
    expect(values()).toMatchObject(before);
    expect(values().sender).not.toBe(sender);
    write('Text', 'Ahoj');
    send();
    await act(() => sendQueue.flushAll());
    expect(drafts()).toEqual([{ ...content, accountId: primary?.id, body: 'Ahoj' }]);
  });
});

describe('compose button', () => {
  it('is shown only in Pošta and only with an account', async () => {
    const gate = hold();
    const { base } = actionClient();
    renderMobile({
      client: {
        ...base,
        listAccounts: async () => {
          await gate.released;
          return base.listAccounts();
        },
      },
    });
    const button = () => screen.queryByRole('button', { name: 'Napísať mail' });
    await screen.findByRole('list', { name: 'Konverzácie' });
    expect(button()).toBeNull();
    gate.release();
    await waitFor(() => {
      expect(button()).not.toBeNull();
    });
    expect(button()?.tagName).toBe('BUTTON');
    for (const name of ['Úlohy', 'Hľadať']) {
      fireEvent.click(screen.getByRole('tab', { name }));
      expect(button()).toBeNull();
    }
  });

  it('is missing without accounts, and so is the reply', async () => {
    const { thread } = await findInbox(actionClient(), () => true);
    const { base } = actionClient();
    renderMobile({ client: only(0)(base) });
    await screen.findByRole('list', { name: 'Konverzácie' });
    act(() => {
      useMobileUi.getState().openThread(thread.id, 'mail');
    });
    await waitFor(() => {
      expect(barLabels()).toEqual(['Hotovo', 'Pripomenúť']);
    });
    expect(screen.queryByRole('button', { name: 'Napísať mail', hidden: true })).toBeNull();
  });
});
