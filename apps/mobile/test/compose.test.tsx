import { buildReplyDraft, sendQueue } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import { isChanged } from '@relay/client/mobile';
import type { MailAccount } from '@relay/shared';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { actionClient } from './support/action-client';
import {
  editor,
  errorOf,
  expectFocus,
  field,
  openNewMail,
  openReply,
  queryEditor,
  renderCompose,
  renderReply,
  send,
  toastText,
  TWO_RECIPIENTS,
  values,
  write,
} from './support/composer';
import { tap } from './support/mail-list';
import { findInbox, queryLayer } from './support/thread-screen';

const senderOf = ({ displayName, email }: MailAccount): string => `${displayName} ${email}`;

const byName = (accounts: readonly MailAccount[], key: string): MailAccount => {
  const account = accounts.find(({ id }) => id === demoIds.account(key));
  expect(account).toBeDefined();
  return account as MailAccount;
};

const discardDialog = () => screen.getByRole('alertdialog');

describe('composer', () => {
  it('prefills a reply', async () => {
    const source = actionClient();
    const found = await findInbox(
      source,
      ({ thread }) => thread.accountId === demoIds.account('os'),
    );
    const { base, detail } = await renderReply(found.thread.id);
    openReply();
    const accounts = await base.listAccounts();
    const account = byName(accounts, 'os');
    const expected = buildReplyDraft(detail, '', account, accounts);
    expect(expected.to).toHaveLength(1);
    expect(useMobileUi.getState().composer?.content).toEqual(expected);
    expect(values()).toEqual({
      title: 'Odpoveď',
      sender: expect.stringContaining(senderOf(account)) as string,
      chips: [expected.to[0]?.name],
      recipientText: '',
      subject: expected.subject,
      body: '',
    });
    detail.replySuggestions.forEach(({ label, body }) => {
      expect(editor().textContent).not.toContain(label);
      expect(editor().textContent).not.toContain(body);
    });
  });

  it('starts new mail from the selected account, or the primary one for all accounts', async () => {
    const { accounts } = await renderCompose();
    const primary = accounts.find(({ isPrimary }) => isPrimary) as MailAccount;
    const other = byName(accounts, 'fl');
    openNewMail();
    expect(values().sender).toContain(senderOf(primary));
    expect([...editor().querySelectorAll('label')].map(({ textContent }) => textContent)).toEqual([
      'Od',
      'Komu',
      'Predmet',
      'Text',
    ]);
    expect(
      within(editor())
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label') ?? button.textContent),
    ).toEqual(['Zavrieť', 'Odoslať', expect.stringContaining(primary.email)]);
    tap(/^Od /);
    const sheet = screen.getByRole('dialog', { name: 'Od' });
    expect(within(sheet).getAllByRole('button', { pressed: true })).toHaveLength(1);
    expect(within(sheet).queryByText('Všetky účty')).toBeNull();
    fireEvent.click(within(sheet).getByRole('button', { name: new RegExp(other.email) }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(values().sender).toContain(senderOf(other));
    expect(useMobileUi.getState().scope).toBe('all');
    tap('Zavrieť');
    tap('Zahodiť');
    act(() => {
      useMobileUi.getState().selectScope(other.id);
    });
    openNewMail();
    expect(values().sender).toContain(senderOf(other));
  });

  it('accepts several recipients', async () => {
    const { drafts } = await renderCompose();
    openNewMail();
    write('Komu', TWO_RECIPIENTS);
    expect(values()).toMatchObject({ chips: ['a@b.sk'], recipientText: 'Jana <jana@b.sk>' });
    write('Predmet', 'Víkend');
    write('Text', 'Ahoj');
    send();
    await act(() => sendQueue.flushAll());
    expect(drafts().map(({ to, subject }) => ({ to, subject }))).toEqual([
      {
        to: [
          { name: null, email: 'a@b.sk' },
          { name: 'Jana', email: 'jana@b.sk' },
        ],
        subject: 'Víkend',
      },
    ]);
  });

  it('explains a problem next to its field', async () => {
    const { sent } = await renderCompose();
    openNewMail();
    tap('Odoslať');
    expect(errorOf('Komu')).toBe('Doplň, komu správu posielaš');
    expect(errorOf('Predmet')).toBeNull();
    await expectFocus(() => field('Komu'));
    write('Text', 'Ahoj');
    expect(errorOf('Komu')).toBe('Doplň, komu správu posielaš');
    act(() => {
      field('Predmet').focus();
    });
    write('Komu', 'zle');
    expect(errorOf('Komu')).toBeNull();
    tap('Odoslať');
    expect(errorOf('Komu')).toBe('Oprav neplatnú adresu zle');
    await expectFocus(() => field('Komu'));
    expect(values()).toMatchObject({ chips: [], recipientText: 'zle' });
    fireEvent.blur(field('Komu'));
    expect(values()).toMatchObject({ chips: ['zleNeplatná adresa'], recipientText: '' });
    expect(errorOf('Komu')).toBe('Oprav neplatnú adresu zle');
    fireEvent.keyDown(field('Komu'), { key: 'Backspace' });
    expect(errorOf('Komu')).toBeNull();
    write('Komu', 'a@b.sk');
    write('Predmet', '  ');
    tap('Odoslať');
    expect(errorOf('Komu')).toBeNull();
    expect(errorOf('Predmet')).toBe('Doplň predmet správy');
    await expectFocus(() => field('Predmet'));
    write('Predmet', 'Víkend');
    expect(errorOf('Predmet')).toBeNull();
    expect(toastText()).toBeNull();
    expect(values().body).toBe('Ahoj');
    send();
    expect(sent).toEqual([]);
    await act(() => sendQueue.flushAll());
    expect(sent).toHaveLength(1);
  });

  describe('asks before discarding changed text', () => {
    it('closes immediately when nothing really changed', async () => {
      await renderCompose();
      openNewMail();
      ['Komu', 'Predmet', 'Text'].forEach((label) => {
        write(label, 'abc');
        write(label, '');
      });
      tap('Zavrieť');
      expect(queryEditor()).toBeNull();
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it.each([
      ['Komu', 'jana'],
      ['Predmet', 'Víkend'],
      ['Text', 'Ahoj'],
    ])('offers two choices for %s and never saves a draft', async (label, text) => {
      const { base } = await renderCompose();
      const draftsBefore = structuredClone(await base.listDrafts());
      openNewMail();
      write(label, text);
      const keepWriting = [
        () => {
          tap('Pokračovať v písaní');
        },
        () => {
          fireEvent.keyDown(document.body, { key: 'Escape' });
        },
        () => {
          fireEvent.mouseDown(discardDialog().parentElement ?? document.body);
        },
      ];
      keepWriting.forEach((keep) => {
        tap('Zavrieť');
        expect(
          within(discardDialog())
            .getAllByRole('button')
            .map(({ textContent }) => textContent),
        ).toEqual(['Pokračovať v písaní', 'Zahodiť']);
        expect(editor().closest('[inert]')).not.toBeNull();
        keep();
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(editor().textContent + field(label).value).toContain(text);
      });
      tap('Zavrieť');
      tap('Zahodiť');
      expect(queryEditor()).toBeNull();
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(await base.listDrafts()).toEqual(draftsBefore);
      openNewMail();
      expect(values()).toMatchObject({ chips: [], recipientText: '', subject: '', body: '' });
    });

    it('keeps the thread of a reply open', async () => {
      const { thread } = await findInbox(actionClient(), () => true);
      const { calls } = await renderReply(thread.id);
      openReply();
      write('Text', 'Ahoj');
      tap('Zavrieť');
      tap('Zahodiť');
      expect(queryEditor()).toBeNull();
      expect(queryLayer()).not.toBeNull();
      expect(queryLayer()?.closest('[inert]')).toBeNull();
      expect(calls.filter(({ action }) => action.type === 'archive')).toEqual([]);
    });
  });

  it('never replaces an open editor', async () => {
    const { accounts } = await renderCompose();
    openNewMail();
    write('Text', 'Rozpísané');
    const opened = useMobileUi.getState().composer;
    expect(opened).not.toBeNull();
    expect(opened === null || isChanged(opened)).toBe(false);
    act(() => {
      useMobileUi.getState().openComposer({
        ...(opened as NonNullable<typeof opened>),
        recipientText: accounts[0]?.email ?? '',
      });
    });
    expect(useMobileUi.getState().composer).toBe(opened);
    expect(values().body).toBe('Rozpísané');
  });
});
