// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { slackAppCreationUrl } from '@relay/slack-core/manifest';
import type { ConnectChatInput } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi } from '../src/state/ui-store';
import { useToastStore } from '../src/state/toast-store';
import { gate } from './features-support';
import { renderHub } from './support/hub-app';
import { resetStores } from './support/render-app';

const USER_TOKEN = ['xoxp', 'test', '1'].join('-');
const APP_TOKEN = ['xapp', 'test', '1'].join('-');
const USER_FIELD = 'Používateľský token';
const APP_FIELD = 'Token aplikácie';

const settings = () => within(screen.getByRole('dialog', { name: 'Nastavenia' }));

const openSlack = (adding = false) => {
  act(() => {
    setUi({ overlay: { kind: 'settings', section: 'messenger', adding } });
  });
};

const click = (name: string | RegExp) => {
  fireEvent.click(settings().getByRole('button', { name }));
};

const type = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

const sendTokens = () => {
  type(USER_FIELD, USER_TOKEN);
  type(APP_FIELD, APP_TOKEN);
  click('Pripojiť');
};

const connecting = (chat: ChatClient, answer: ChatClient['connect']) => {
  const received: ConnectChatInput[] = [];
  const client: ChatClient = {
    ...chat,
    connect: (input) => {
      received.push(input);
      return answer(input);
    },
  };
  return { client, received };
};

describe('connecting Slack', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('empties both tokens as soon as they are sent and never stores them', async () => {
    const held = gate();
    const demo = createDemoChatClient({ connected: false });
    const { client, received } = connecting(demo, (input) =>
      held.wait().then(() => demo.connect(input)),
    );
    const { storage } = renderHub({ chat: client });
    openSlack(true);
    await screen.findByLabelText(USER_FIELD);

    sendTokens();

    expect(received).toHaveLength(1);
    expect(screen.getByLabelText(USER_FIELD)).toHaveProperty('value', '');
    expect(screen.getByLabelText(APP_FIELD)).toHaveProperty('value', '');
    held.open();
    expect(await screen.findByRole('region', { name: /^Slack / })).toBeDefined();
    expect([...storage.data.values()].join()).not.toContain(USER_TOKEN);
    expect(document.body.innerHTML).not.toContain(USER_TOKEN);
  });

  it('marks the first wrong field, focuses it and returns there after a refusal', async () => {
    const demo = createDemoChatClient({ connected: false });
    const { client } = connecting(demo, () => Promise.reject(new Error('odmietnuté')));
    renderHub({ chat: client });
    openSlack(true);
    await screen.findByLabelText(USER_FIELD);
    type(USER_FIELD, USER_TOKEN);

    click('Pripojiť');

    const app = screen.getByLabelText(APP_FIELD);
    expect(app.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => {
      expect(document.activeElement).toBe(app);
    });

    sendTokens();
    await screen.findByRole('alert');

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText(USER_FIELD));
    });
  });

  it('explains the steps and opens Slack with the prepared manifest', async () => {
    const { opened } = renderHub();
    openSlack(true);

    const steps = await screen.findByRole('list', { name: 'Postup pre Slack' });
    expect(within(steps).getAllByRole('listitem')).toHaveLength(3);
    click('Otvoriť Slack');

    expect(opened).toEqual([slackAppCreationUrl()]);
  });

  it('adds another workspace next to the connected ones', async () => {
    renderHub({ chat: createDemoChatClient() });
    openSlack();
    await screen.findByRole('region', { name: 'Slack Acme Digital' });
    expect(screen.queryByLabelText(USER_FIELD)).toBeNull();

    click('Pripojiť ďalší pracovný priestor');

    const field = await screen.findByLabelText(USER_FIELD);
    await waitFor(() => {
      expect(document.activeElement).toBe(field);
    });
    click(/^Zrušiť/);
    await waitFor(() => {
      expect(document.activeElement).toBe(
        settings().getByRole('button', { name: 'Pripojiť ďalší pracovný priestor' }),
      );
    });
  });

  it('reconnects one workspace and says when the tokens belong to another', async () => {
    const demo = createDemoChatClient();
    const others = (await demo.listConnections()).filter(({ id }) => id !== demoChatIds.acme);
    const other = others[0];
    expect(other).toBeDefined();
    const { client, received } = connecting(demo, () =>
      other === undefined ? Promise.reject(new Error('chýba')) : Promise.resolve(other),
    );
    renderHub({ chat: client });
    openSlack();
    await screen.findByRole('region', { name: 'Slack Acme Digital' });

    click('Znova pripojiť Acme Digital');
    expect(settings().getByRole('heading', { name: 'Znova pripojiť Acme Digital' })).toBeDefined();
    sendTokens();

    await waitFor(() => {
      expect(useToastStore.getState().toast?.message).toContain('Tokeny patria inému priestoru');
    });
    expect(received).toHaveLength(1);
  });

  it('disconnects only the chosen workspace', async () => {
    const demo = createDemoChatClient();
    renderHub({ chat: demo });
    openSlack();
    const card = await screen.findByRole('region', { name: 'Slack Acme Digital' });
    const before = (await demo.listConnections()).length;
    expect(before).toBeGreaterThan(1);

    fireEvent.click(within(card).getByRole('button', { name: 'Odpojiť' }));
    fireEvent.click(
      within(await screen.findByRole('alertdialog', { name: 'Odpojiť Acme Digital?' })).getByRole(
        'button',
        { name: /^Odpojiť/ },
      ),
    );

    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Slack Acme Digital' })).toBeNull();
    });
    expect(await demo.listConnections()).toHaveLength(before - 1);
  });

  it('is not offered with a server', async () => {
    renderHub({ synced: true });
    openSlack(true);

    expect(
      await settings().findByText('Slack funguje len v lokálnom režime, bez servera.'),
    ).toBeDefined();
    expect(screen.queryByLabelText(USER_FIELD)).toBeNull();
  });
});
