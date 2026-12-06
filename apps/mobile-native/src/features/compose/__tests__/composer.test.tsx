import { buildReplyDraft, primaryAccountOf } from '@relay/client';
import type { OutgoingMail } from '@relay/client/mobile';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  accountOf,
  currentRouteName,
  DISCARD_QUESTION,
  fullName,
  navigateInAct,
  openReplyComposer,
  pressAlertButton,
  renderInbox,
  replyOf,
  senderButton,
  spyOnAlert,
  stackRouteNames,
  stackRoutes,
  startNewMail,
  typeInto,
} from '../../../../test/support/composer-driver';
import { chooseAccount, findRowFor } from '../../../../test/support/inbox-driver';
import { rootNavigation } from '../../../navigation/root-navigation';
import { closeComposedMail, reopenComposedMail } from '../composer-navigation';
import { resetComposerSessions, useComposerSessions } from '../composer-sessions';

const PENDING_BASIS = { messageIdHeader: '<composer@relay.test>', states: ['pending'] } as const;

afterEach(() => {
  jest.restoreAllMocks();
  resetComposerSessions();
});

describe('composer', () => {
  it('starts new mail from the selected account or the primary one in Všetky účty', async () => {
    const { accounts } = await renderInbox();
    const primary = primaryAccountOf(accounts);
    const personal = accountOf(accounts, 'os');
    expect(primary).not.toBeNull();
    expect(personal).toBeDefined();
    if (primary === null || personal === undefined) {
      return;
    }

    await startNewMail();
    expect(senderButton(primary)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));
    await waitFor(() => {
      expect(screen.queryByRole('header', { name: 'Nový mail' })).toBeNull();
    });

    await chooseAccount('Všetky účty', personal.displayName);
    await startNewMail();

    expect(senderButton(personal)).toBeTruthy();
  });

  it('opens a reply session filled like buildReplyDraft', async () => {
    const { client } = await renderInbox();
    const source = await replyOf(client, 'os');
    if (source === null) {
      return;
    }
    const account = accountOf(source.accounts, 'os');
    expect(account).toBeDefined();
    if (account === undefined) {
      return;
    }
    const expected = buildReplyDraft(source.detail, '', account, source.accounts);

    await openReplyComposer(source.detail, source.accounts);

    expect(expected.subject.startsWith('Re: ')).toBe(true);
    expect(senderButton(account)).toBeTruthy();
    expect(screen.getByLabelText('Predmet').props.value).toBe(expected.subject);
    expect(expected.to.length).toBeGreaterThan(0);
    expected.to.forEach(({ email }) => {
      expect(screen.getByRole('button', { name: `Odstrániť ${email}` })).toBeTruthy();
    });
  });

  it('turns finished recipients into chips that can be removed', async () => {
    await renderInbox();
    await startNewMail();

    await typeInto('Komu', 'jana@firma.sk, peter@');

    expect(screen.getByLabelText('Komu').props.value).toBe('peter@');
    await fireEvent.press(screen.getByRole('button', { name: 'Odstrániť jana@firma.sk' }));
    expect(screen.queryByRole('button', { name: 'Odstrániť jana@firma.sk' })).toBeNull();
  });

  it('asks before discarding changed text', async () => {
    const alert = spyOnAlert();
    await renderInbox();
    await startNewMail();
    await typeInto('Text', 'Rozpísaný text');

    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));

    expect(alert).toHaveBeenCalledWith(DISCARD_QUESTION, undefined, [
      expect.objectContaining({ text: 'Pokračovať v písaní', style: 'cancel' }),
      expect.objectContaining({ text: 'Zahodiť', style: 'destructive' }),
    ]);
    await pressAlertButton(alert, 'Pokračovať v písaní');
    expect(screen.getByLabelText('Text').props.value).toBe('Rozpísaný text');
    expect(currentRouteName()).toBe('Compose');

    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));
    await pressAlertButton(alert, 'Zahodiť');

    await waitFor(() => {
      expect(currentRouteName()).toBe('Inbox');
    });
    expect(screen.queryByRole('header', { name: 'Nový mail' })).toBeNull();
    expect(useComposerSessions.getState().sessions).toEqual({});
  });

  it('closes without asking when nothing changed', async () => {
    const alert = spyOnAlert();
    await renderInbox();
    await startNewMail();

    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));

    await waitFor(() => {
      expect(currentRouteName()).toBe('Inbox');
    });
    expect(alert).not.toHaveBeenCalled();
  });

  it('changes the sender among accounts', async () => {
    const { accounts } = await renderInbox();
    const primary = primaryAccountOf(accounts);
    const freelance = accountOf(accounts, 'fl');
    if (primary === null || freelance === undefined) {
      expect(freelance).toBeDefined();
      return;
    }
    await startNewMail();

    await fireEvent.press(senderButton(primary));
    await fireEvent.press(await screen.findByRole('button', { name: fullName(freelance) }));

    await waitFor(() => {
      expect(currentRouteName()).toBe('Compose');
    });
    expect(senderButton(freelance)).toBeTruthy();
  });

  it('returns to the list after closing a reply and reopens thread and composer', async () => {
    const alert = spyOnAlert();
    const { client } = await renderInbox();
    const source = await replyOf(client, 'os');
    if (source === null) {
      return;
    }
    await fireEvent.press(await findRowFor(source.detail.thread.subject));
    await screen.findByRole('header', { name: source.detail.thread.subject });
    const sessionId = await openReplyComposer(source.detail, source.accounts);
    await typeInto('Text', 'Moja odpoveď');
    const session = useComposerSessions.getState().sessions[sessionId]?.session;
    expect(session).toBeDefined();
    if (session === undefined) {
      return;
    }
    const mail: OutgoingMail = {
      session,
      thread: { threadId: source.detail.thread.id, origin: 'mail' },
    };

    await navigateInAct(() => {
      closeComposedMail(rootNavigation, mail);
    });

    await waitFor(() => {
      expect(currentRouteName()).toBe('Inbox');
    });
    expect(stackRouteNames()).toEqual(['Inbox']);
    expect(alert).not.toHaveBeenCalled();

    const reopened = useComposerSessions
      .getState()
      .reopen(mail, { notice: null, journalId: 'journal-1', warn: false, basis: PENDING_BASIS });
    await navigateInAct(() => {
      reopenComposedMail(rootNavigation, mail, reopened);
    });

    expect(await screen.findByRole('header', { name: 'Odpoveď' })).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Inbox', 'Thread', 'Compose']);
    expect(stackRoutes()[1]?.params).toEqual({
      threadId: source.detail.thread.id,
      origin: 'mail',
    });
    expect(screen.getByLabelText('Text').props.value).toBe('Moja odpoveď');
  });

  it('asks before discarding a reopened mail even without edits', async () => {
    const alert = spyOnAlert();
    const { accounts } = await renderInbox();
    const account = primaryAccountOf(accounts);
    if (account === null) {
      expect(account).not.toBeNull();
      return;
    }
    const opened = useComposerSessions.getState().openNewMail(account);
    const draft = useComposerSessions.getState().sessions[opened]?.session;
    if (draft === undefined) {
      expect(draft).toBeDefined();
      return;
    }
    const reopened = useComposerSessions
      .getState()
      .reopen(
        { session: draft, thread: null },
        { notice: null, journalId: 'journal-2', warn: false, basis: PENDING_BASIS },
      );
    await navigateInAct(() => {
      reopenComposedMail(rootNavigation, { session: draft, thread: null }, reopened);
    });
    await screen.findByRole('header', { name: 'Nový mail' });

    await fireEvent.press(screen.getByRole('button', { name: 'Zrušiť' }));

    expect(alert).toHaveBeenCalledWith(DISCARD_QUESTION, undefined, expect.any(Array));
  });
});
