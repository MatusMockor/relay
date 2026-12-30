// @vitest-environment jsdom
import './support/node-network-globals';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SOURCES } from '../../src/renderer/src/state/folders';
import { useToastStore } from '../../src/renderer/src/state/toast-store';
import { setUi, useUiStore } from '../../src/renderer/src/state/ui-store';
import { resetMessenger } from '../../src/renderer/test/support/messenger';
import { openChatApp } from './support/chat-search';
import { ACME, OWNER, SEVERKA } from './support/slack-seed';
import { type SlackDesktop, startSlackDesktop } from './support/slack-desktop';

const USER_FIELD = 'Používateľský token';

describe('reconnecting a Slack workspace', () => {
  let slack: SlackDesktop;

  const settings = () => within(screen.getByRole('dialog', { name: 'Nastavenia' }));

  const openForm = async (workspace: string): Promise<void> => {
    await openChatApp(slack, SOURCES);
    act(() => {
      setUi({ overlay: { kind: 'settings', section: 'messenger', adding: false } });
    });
    fireEvent.click(await screen.findByRole('button', { name: `Znova pripojiť ${workspace}` }));
    await screen.findByLabelText(USER_FIELD);
  };

  const send = ({ userToken, appToken }: SlackDesktop['acme']['self']): void => {
    fireEvent.change(screen.getByLabelText(USER_FIELD), { target: { value: userToken } });
    fireEvent.change(screen.getByLabelText('Token aplikácie'), { target: { value: appToken } });
    fireEvent.click(settings().getByRole('button', { name: 'Pripojiť' }));
  };

  const accepted = (): number[] =>
    [slack.acme, slack.severka].map(({ socket }) => socket.acceptedCount);

  beforeEach(async () => {
    resetMessenger();
    slack = await startSlackDesktop();
  });
  afterEach(async () => {
    resetMessenger();
    await slack.close();
  });

  it('refuses the tokens of another workspace and changes neither of them', async () => {
    await openForm(ACME);
    const before = { connections: await slack.client.listConnections(), accepted: accepted() };

    send(slack.severka.self);

    expect((await settings().findByRole('alert')).textContent).toBe(
      'Tokeny patria inému pracovnému priestoru alebo účtu. Nič sa nezmenilo.',
    );
    expect(settings().getByRole('heading', { name: `Znova pripojiť ${ACME}` })).toBeDefined();
    expect(await slack.client.listConnections()).toEqual(before.connections);
    expect(accepted()).toEqual(before.accepted);
  });

  it('returns to the first field after a refusal', async () => {
    await openForm(ACME);
    slack.acme.failNext('auth.test', { status: 200, body: { ok: false, error: 'invalid_auth' } });

    send(slack.acme.self);

    await settings().findByRole('alert');
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText(USER_FIELD));
    });
  });

  it('names the scope the application token is missing', async () => {
    await openForm(ACME);
    slack.acme.failNext('apps.connections.open', {
      status: 200,
      body: { ok: false, error: 'missing_scope', needed: 'connections:write' },
    });

    send(slack.acme.self);

    expect((await settings().findByRole('alert')).textContent).toContain('connections:write');
  });

  it('keeps the settings closed when Slack answers after the owner left', async () => {
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await openForm(SEVERKA);
    slack.door.wait = ({ method }) => (method === 'auth.test' ? answered : Promise.resolve());
    send(slack.severka.self);
    act(() => {
      setUi({ overlay: null });
    });

    answer();

    await waitFor(() => {
      expect(useToastStore.getState().toast?.message).toBe(`Pripojené: ${SEVERKA}`);
    });
    expect(useUiStore.getState().overlay).toBeNull();
  });

  it('tells on the sources page why Slack stopped', async () => {
    await openChatApp(slack, SOURCES);

    slack.acme.socket.sendEvent({ type: 'tokens_revoked', tokens: { oauth: [OWNER] } });

    expect(await screen.findByText(new RegExp(`^${ACME}: Slack odmietol`))).toBeDefined();
  });
});
