import { messageProblem, parseRecipients, primaryAccountOf } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, screen } from '@testing-library/react-native';
import {
  currentRouteName,
  renderInbox,
  replyOf,
  startNewMail,
  SubmitProbe,
  typeInto,
} from '../../../../test/support/composer-driver';
import { renderWithClient } from '../../../../test/support/render-app';
import { resetComposerSessions, useComposerSessions } from '../composer-sessions';

afterEach(() => {
  jest.restoreAllMocks();
  resetComposerSessions();
});

describe('composer validation', () => {
  it('stops sending without a recipient and explains it at the field', async () => {
    await renderInbox();
    await startNewMail();
    await typeInto('Text', 'Ahoj');

    await fireEvent.press(screen.getByRole('button', { name: 'Odoslať' }));

    const problem = await screen.findByText('Doplň, komu správu posielaš');
    expect(problem.props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByLabelText('Komu').props.accessibilityHint).toBe(
      'Doplň, komu správu posielaš',
    );
  });

  it('marks an invalid address', async () => {
    await renderInbox();
    await startNewMail();
    await typeInto('Komu', 'nie-je-adresa');
    await typeInto('Text', 'Ahoj');
    const expected = messageProblem({
      recipients: { to: parseRecipients('nie-je-adresa'), cc: [], bcc: [] },
      subject: '',
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Odoslať' }));

    expect(expected).not.toBeNull();
    expect(await screen.findByText(expected ?? '')).toBeTruthy();
  });

  it('stops sending without a subject and explains it at the field', async () => {
    await renderInbox();
    await startNewMail();
    await typeInto('Komu', 'jana@firma.sk');
    await typeInto('Text', 'Ahoj');

    await fireEvent.press(screen.getByRole('button', { name: 'Odoslať' }));

    expect(await screen.findByText('Doplň predmet správy')).toBeTruthy();
    expect(screen.getByLabelText('Predmet').props.accessibilityHint).toBe('Doplň predmet správy');
    expect(currentRouteName()).toBe('Compose');
  });

  it('allows an empty body', async () => {
    const client = createDemoMailClient();
    const accounts = await client.listAccounts();
    const sessions = useComposerSessions.getState();
    const account = primaryAccountOf(accounts);
    expect(account).not.toBeNull();
    if (account === null) {
      return;
    }
    const sessionId = sessions.openNewMail(account);
    const session = useComposerSessions.getState().sessions[sessionId]?.session;
    expect(session).toBeDefined();
    if (session === undefined) {
      return;
    }
    sessions.update(sessionId, {
      ...session,
      content: {
        ...session.content,
        to: [{ name: null, email: 'jana@firma.sk' }],
        subject: 'Víkend',
        body: '',
      },
    });
    const onSubmit = jest.fn<undefined, [string]>();
    await renderWithClient(
      client,
      <NavigationContainer>
        <SubmitProbe sessionId={sessionId} onSubmit={onSubmit} />
      </NavigationContainer>,
    );

    await fireEvent.press(await screen.findByRole('button', { name: 'Odoslať' }));

    expect(onSubmit).toHaveBeenCalledWith(sessionId);
  });

  it('allows a reply without text', async () => {
    const client = createDemoMailClient();
    const source = await replyOf(client, 'os');
    if (source === null) {
      return;
    }
    const sessionId = useComposerSessions
      .getState()
      .openReply(source.detail, source.accounts, 'mail');
    const onSubmit = jest.fn<undefined, [string]>();
    await renderWithClient(
      client,
      <NavigationContainer>
        <SubmitProbe sessionId={sessionId} onSubmit={onSubmit} />
      </NavigationContainer>,
    );

    await fireEvent.press(await screen.findByRole('button', { name: 'Odoslať' }));

    expect(onSubmit).toHaveBeenCalledWith(sessionId);
  });
});
