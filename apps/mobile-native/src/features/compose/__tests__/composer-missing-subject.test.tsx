import { primaryAccountOf } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { NavigationContainer } from '@react-navigation/native';
import type { DraftContent } from '@relay/shared';
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { AlertOptions } from 'react-native';
import {
  pressAlertButton,
  spyOnAlert,
  SubmitProbe,
} from '../../../../test/support/composer-driver';
import { renderWithClient } from '../../../../test/support/render-app';
import { resetComposerSessions, useComposerSessions } from '../composer-sessions';

afterEach(() => {
  jest.restoreAllMocks();
  resetComposerSessions();
});

const JANA = { name: null, email: 'jana@firma.sk' };

const renderProbe = async () => {
  const client = createDemoMailClient();
  const account = primaryAccountOf(await client.listAccounts());
  expect(account).not.toBeNull();
  const sessionId = account === null ? '' : useComposerSessions.getState().openNewMail(account);
  update(sessionId, { to: [JANA], body: 'Ahoj' });
  const onSubmit = jest.fn<undefined, [string]>();
  await renderWithClient(
    client,
    <NavigationContainer>
      <SubmitProbe sessionId={sessionId} onSubmit={onSubmit} />
    </NavigationContainer>,
  );
  return { sessionId, onSubmit, submit: await screen.findByRole('button', { name: 'Odoslať' }) };
};

const update = (sessionId: string, changes: Partial<DraftContent>) => {
  const sessions = useComposerSessions.getState();
  const session = sessions.sessions[sessionId]?.session;
  expect(session).toBeDefined();
  if (session === undefined) {
    return;
  }
  sessions.update(sessionId, { ...session, content: { ...session.content, ...changes } });
};

const edit = async (sessionId: string, changes: Partial<DraftContent>) => {
  await act(() => {
    update(sessionId, changes);
  });
};

describe('composer without a subject', () => {
  it('submits only after the missing subject is confirmed', async () => {
    const alert = spyOnAlert();
    const { sessionId, onSubmit, submit } = await renderProbe();

    await fireEvent.press(submit);
    await pressAlertButton(alert, 'Doplniť predmet');
    expect(onSubmit).not.toHaveBeenCalled();

    await fireEvent.press(submit);
    await pressAlertButton(alert, 'Odoslať');
    expect(onSubmit).toHaveBeenCalledWith(sessionId);
    expect(useComposerSessions.getState().sessions[sessionId]?.session.content.subject).toBe('');
  });

  it('raises one question for a rapid double tap', async () => {
    const alert = spyOnAlert();
    const { onSubmit, submit } = await renderProbe();

    await fireEvent.press(submit);
    await fireEvent.press(submit);

    expect(alert).toHaveBeenCalledTimes(1);
    await pressAlertButton(alert, 'Odoslať');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('asks again after the question was dismissed', async () => {
    const alert = spyOnAlert();
    const { submit } = await renderProbe();
    await fireEvent.press(submit);
    const options: AlertOptions | undefined = alert.mock.calls[0]?.[3];
    expect(options?.cancelable).toBe(true);

    await act(() => {
      options?.onDismiss?.();
    });
    await fireEvent.press(submit);

    expect(alert).toHaveBeenCalledTimes(2);
  });

  it('checks the current mail again when the send is confirmed', async () => {
    const alert = spyOnAlert();
    const { sessionId, onSubmit, submit } = await renderProbe();
    await fireEvent.press(submit);

    await edit(sessionId, { to: [] });
    await pressAlertButton(alert, 'Odoslať');

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends the mail as it is when the send is confirmed', async () => {
    const alert = spyOnAlert();
    const { sessionId, onSubmit, submit } = await renderProbe();
    await fireEvent.press(submit);

    await edit(sessionId, { body: 'Ahoj, upravené' });
    await pressAlertButton(alert, 'Odoslať');

    expect(onSubmit).toHaveBeenCalledWith(sessionId);
    expect(useComposerSessions.getState().sessions[sessionId]?.session.content.body).toBe(
      'Ahoj, upravené',
    );
  });
});
