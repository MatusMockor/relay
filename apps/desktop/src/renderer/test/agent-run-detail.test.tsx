// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentRunDetail } from '../src/features/agents/AgentRunDetail';
import { AGENTS, agentsFolder } from '../src/state/folders';
import { setUi, useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub, agentSnapshot } from './support/agent-bridge';
import { agentsFixture } from './support/agents-fixture';
import { renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

const select = (agentRunKey: string | null) => {
  act(() => {
    setUi({ agentRunKey });
  });
};

const click = (name: string) => {
  act(() => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

const connections = () => within(screen.getByRole('region', { name: 'Pripojenia' }));

describe('agent run detail', () => {
  let agents: AgentBridgeStub;

  beforeEach(() => {
    resetStores();
    setUi({ folder: AGENTS });
    agents = new AgentBridgeStub();
    agents.overview = agentsFixture();
  });

  afterEach(() => {
    resetStores();
  });

  it('shows the facts of the selected run and opens it in its app', async () => {
    select('t3:older-question');
    const opened = renderAgents(<AgentRunDetail />, agents);

    const run = within(await screen.findByRole('region', { name: 'older-question' }));
    expect(run.getByText('Čaká na teba')).toBeDefined();
    expect(run.getByText('Čaká na odpoveď alebo schválenie')).toBeDefined();
    expect(run.getAllByRole('term').map(({ textContent }) => textContent)).toEqual([
      'Projekt',
      'Stroj',
      'Aktualizácia',
    ]);
    expect(run.getAllByRole('definition').map(({ textContent }) => textContent)).toEqual([
      'Plamienka',
      'Notebook',
      expect.stringMatching(/^Dnes o \d{1,2}:00$/),
    ]);
    click('Otvoriť v T3 Code');
    expect(opened).toEqual(['https://t3.example.test/older-question']);
  });

  it('says plainly that a run has no link', async () => {
    select('paperclip:broken');
    renderAgents(<AgentRunDetail />, agents);

    expect(
      await screen.findByText('Táto úloha nemá odkaz. Nájdeš ju priamo v aplikácii Paperclip.'),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Otvoriť/ })).toBeNull();
  });

  it('follows the first run of the list until one is selected', async () => {
    renderAgents(<AgentRunDetail />, agents);
    expect(await screen.findByRole('region', { name: 'newer-question' })).toBeDefined();

    act(() => {
      setUi({ folder: agentsFolder('t3') });
    });
    expect(await screen.findByRole('region', { name: 'older-question' })).toBeDefined();
  });

  it('marks the data of an unreachable source as old', async () => {
    agents.overview = agentsFixture().map((snapshot) =>
      snapshot.source === 't3' ? { ...snapshot, status: 'offline' } : snapshot,
    );
    select('t3:busy');
    renderAgents(<AgentRunDetail />, agents);

    expect(await screen.findByText(/^T3 Code teraz neodpovedá\. Údaje sú z/)).toBeDefined();
    expect(connections().getByText('Nedostupné')).toBeDefined();
  });

  it('lists the state of every visible source and leads to its setup', async () => {
    agents.overview = [
      ...agentsFixture().filter(({ source }) => source !== 'paperclip'),
      agentSnapshot({ source: 'paperclip', status: 'notConfigured' }),
    ];
    renderAgents(<AgentRunDetail />, agents);
    await screen.findByText('Pripojené');

    expect(connections().getByText('Treba sa prihlásiť')).toBeDefined();
    expect(connections().getByText('Nepripojené')).toBeDefined();
    click('Pripojiť Paperclip');
    expect(useUiStore.getState().overlay).toMatchObject({ kind: 'settings', section: 'agents' });
    click('Prihlásiť Hermes');
    click('Spravovať zdroje');
    expect(useUiStore.getState().folder).toEqual({ kind: 'sources' });
  });

  it('leaves out a hidden source and its runs', async () => {
    select('paperclip:broken');
    renderAgents(<AgentRunDetail />, { bridge: agents.bridge, hiddenSources: ['paperclip'] });

    expect(await screen.findByRole('region', { name: 'older-question' })).toBeDefined();
    expect(connections().queryByText('Paperclip')).toBeNull();
  });

  it('keeps the connections in sight when no run is known', async () => {
    agents.failure = 'Prehľad sa nedá prečítať.';
    renderAgents(<AgentRunDetail />, agents);

    expect(await screen.findAllByText('Nezistené')).toHaveLength(3);
    expect(screen.getByText('Keď tu bude úloha, uvidíš jej detail.')).toBeDefined();
  });
});
