// @vitest-environment jsdom
import { createDemoChatClient } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi } from '../src/state/ui-store';
import { AgentBridgeStub, agentSnapshot } from './support/agent-bridge';
import { type HubOptions, renderHub } from './support/hub-app';
import { resetStores } from './support/render-app';

const SOURCE_TABS = ['Slack', 'Discord', 'Spúšťanie z Discordu', 'T3 Code', 'Hermes', 'Paperclip'];

const open = (options: HubOptions, section: 'accounts' | 'discord' = 'accounts') => {
  renderHub(options);
  act(() => {
    setUi({ overlay: { kind: 'settings', section, adding: false } });
  });
  return within(screen.getByRole('tablist', { name: 'Sekcie nastavení' }));
};

const names = (tabs: ReturnType<typeof open>): string[] =>
  tabs.getAllByRole('tab').map((tab) => tab.getAttribute('id') ?? '');

const stateOf = (tabs: ReturnType<typeof open>, name: string): string | null => {
  const tab = tabs.getByRole('tab', { name });
  return document.getElementById(tab.getAttribute('aria-describedby') ?? '')?.textContent ?? null;
};

describe('sources in the settings navigation', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('stand right after the accounts, whatever is connected or hidden', () => {
    const tabs = open({ settings: { hiddenSources: ['slack', 'hermes'] } });
    const all = names(tabs);
    const start = all.indexOf('settings-tab-accounts') + 1;

    expect(all.slice(start, start + SOURCE_TABS.length)).toEqual(
      SOURCE_TABS.map((name) => tabs.getByRole('tab', { name }).id),
    );
  });

  it('carry the state of each source', async () => {
    const agents = new AgentBridgeStub();
    agents.setup = {
      ...agents.setup,
      config: {
        ...agents.setup.config,
        hermes: { baseUrl: 'https://hermes.example.test', signInProvider: 'github' },
      },
    };
    agents.setStatus('hermes', 'expired');
    agents.overview = [agentSnapshot({ source: 'hermes', status: 'signInRequired' })];
    const tabs = open({
      agents,
      chat: createDemoChatClient(),
      settings: { hiddenSources: ['paperclip'] },
    });

    await waitFor(() => {
      expect(stateOf(tabs, 'Slack')).toBe('Pripojené');
      expect(stateOf(tabs, 'Hermes')).toBe('Treba sa prihlásiť');
    });
    expect(stateOf(tabs, 'Discord')).toBe('Nepripojené');
    expect(stateOf(tabs, 'T3 Code')).toBe('Nepripojené');
    expect(stateOf(tabs, 'Paperclip')).toBe('Skryté');
  });

  it('lead from Discord to launching from Discord', async () => {
    const tabs = open({}, 'discord');

    fireEvent.click(await screen.findByRole('button', { name: 'Nastaviť spúšťanie' }));

    expect(
      tabs.getByRole('tab', { name: 'Spúšťanie z Discordu' }).getAttribute('aria-selected'),
    ).toBe('true');
  });
});
