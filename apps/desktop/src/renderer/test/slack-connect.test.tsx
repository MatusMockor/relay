// @vitest-environment jsdom
import { createDemoChatClient } from '@relay/client/demo';
import { slackAppCreationUrl } from '@relay/slack-core/manifest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi, useUiStore } from '../src/state/ui-store';
import { useToastStore } from '../src/state/toast-store';
import { settle } from './features-support';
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

describe('connecting Slack', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('empties both tokens as soon as they are sent and never stores them', async () => {
    const { storage } = renderHub();
    openSlack(true);
    await screen.findByLabelText(USER_FIELD);

    sendTokens();

    expect(screen.getByLabelText(USER_FIELD)).toHaveProperty('value', '');
    expect(screen.getByLabelText(APP_FIELD)).toHaveProperty('value', '');
    expect(await screen.findByRole('region', { name: /^Slack / })).toBeDefined();
    expect([...storage.data.values()].join()).not.toContain(USER_TOKEN);
    expect(document.body.innerHTML).not.toContain(USER_TOKEN);
  });

  it('marks the first wrong field and focuses it', async () => {
    renderHub();
    openSlack(true);
    await screen.findByLabelText(USER_FIELD);
    type(USER_FIELD, USER_TOKEN);

    click('Pripojiť');

    const app = screen.getByLabelText(APP_FIELD);
    expect(app.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => {
      expect(document.activeElement).toBe(app);
    });
  });

  it.each([
    ['closed settings', null],
    ['another open form', { kind: 'settings', section: 'hermes', adding: true }],
  ] as const)('leaves %s alone when the connection finishes later', async (_name, overlay) => {
    renderHub();
    openSlack(true);
    await screen.findByLabelText(USER_FIELD);

    sendTokens();
    act(() => {
      setUi({ overlay });
    });

    await waitFor(() => {
      expect(useToastStore.getState().toast?.message).toBe('Pripojené: Acme Digital');
    });
    await settle();
    expect(useUiStore.getState().overlay).toEqual(overlay);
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

  it('reconnects exactly the chosen workspace', async () => {
    const demo = createDemoChatClient();
    const before = await demo.listConnections();
    renderHub({ chat: demo });
    openSlack();
    await screen.findByRole('region', { name: 'Slack Štúdio Severka' });

    click('Znova pripojiť Štúdio Severka');
    expect(
      settings().getByRole('heading', { name: 'Znova pripojiť Štúdio Severka' }),
    ).toBeDefined();
    sendTokens();

    await waitFor(() => {
      expect(useToastStore.getState().toast?.message).toBe('Pripojené: Štúdio Severka');
    });
    expect(await demo.listConnections()).toEqual(before);
    expect(screen.queryByLabelText(USER_FIELD)).toBeNull();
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
