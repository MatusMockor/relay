// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentsView } from '../src/features/agents/AgentsView';
import { useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub, agentRun, agentSnapshot } from './support/agent-bridge';
import { renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

const setVisibility = (state: DocumentVisibilityState) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

const click = (name: string) => {
  act(() => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

const groupNames = () =>
  screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.firstChild?.textContent);

describe('agents view', () => {
  let agents: AgentBridgeStub;

  beforeEach(() => {
    resetStores();
    agents = new AgentBridgeStub();
    agents.overview = [
      agentSnapshot({
        source: 't3',
        runs: [
          agentRun({ source: 't3', id: 'done', state: 'done' }),
          agentRun({ source: 't3', id: 'busy', state: 'working' }),
          agentRun({
            source: 't3',
            id: 'older-question',
            state: 'needsMe',
            updatedAt: '2026-12-29T08:00:00.000Z',
          }),
        ],
      }),
      agentSnapshot({
        source: 'hermes',
        status: 'signInRequired',
        detail: 'Prihlásenie vypršalo.',
      }),
      agentSnapshot({
        source: 'paperclip',
        runs: [
          agentRun({ source: 'paperclip', id: 'broken', state: 'failed', url: null }),
          agentRun({
            source: 'paperclip',
            id: 'newer-question',
            state: 'needsMe',
            updatedAt: '2026-12-29T09:00:00.000Z',
          }),
        ],
      }),
    ];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetStores();
  });

  it('puts what waits for the owner first and the newest on top', async () => {
    renderAgents(<AgentsView source={null} />, agents);

    const waiting = await screen.findByRole('region', { name: 'Čaká na teba' });
    expect(groupNames()).toEqual(['Čaká na teba', 'Zlyhalo', 'Pracuje', 'Dokončené']);
    expect(
      within(waiting)
        .getAllByRole('link')
        .map((link) => link.querySelector('.subj')?.textContent),
    ).toEqual(['newer-question', 'older-question']);
  });

  it('opens a run in its own app and offers no link without an address', async () => {
    const opened = renderAgents(<AgentsView source={null} />, agents);

    const link = await screen.findByRole('link', { name: /older-question/ });
    act(() => {
      fireEvent.click(link);
    });

    expect(opened).toEqual(['https://t3.example.test/older-question']);
    expect(screen.queryByRole('link', { name: /broken/ })).toBeNull();
    expect(screen.getByText('broken')).toBeDefined();
  });

  it('shows the state of every source and leads to the settings', async () => {
    renderAgents(<AgentsView source={null} />, agents);

    const hermes = await screen.findByRole('region', { name: 'Hermes' });
    expect(within(hermes).getByText('Treba sa prihlásiť')).toBeDefined();
    expect(within(hermes).getByText('Prihlásenie vypršalo.')).toBeDefined();
    click('Prihlásiť');

    expect(useUiStore.getState().overlay).toMatchObject({ kind: 'settings', section: 'agents' });
  });

  it('follows changes of one source without touching the others', async () => {
    renderAgents(<AgentsView source={null} />, agents);
    await screen.findByText('broken');

    act(() => {
      agents.publish({
        type: 'source.changed',
        snapshot: agentSnapshot({ source: 't3', status: 'offline', detail: 'Server neodpovedá.' }),
      });
    });

    const t3 = await screen.findByRole('region', { name: 'T3 Code' });
    await within(t3).findByText('Nedostupné');
    expect(screen.queryByText('busy')).toBeNull();
    expect(screen.getByText('broken')).toBeDefined();
  });

  it('watches the sources only while the window is visible', async () => {
    renderAgents(<AgentsView source={null} />, agents);
    await screen.findByText('broken');
    expect(agents.watching).toBe(1);

    setVisibility('hidden');
    expect(agents.watching).toBe(0);

    setVisibility('visible');
    expect(agents.watching).toBe(1);
  });

  it('refreshes on request', async () => {
    renderAgents(<AgentsView source={null} />, agents);
    await screen.findByText('broken');
    agents.overview = [agentSnapshot({ source: 't3' })];

    click('Obnoviť');

    await screen.findByText('Nič nebeží a nič na teba nečaká');
    expect(agents.refreshes).toBe(1);
  });

  it('says when nothing is connected', async () => {
    agents.overview = [
      agentSnapshot({ source: 't3', status: 'notConfigured' }),
      agentSnapshot({ source: 'hermes', status: 'offline' }),
    ];
    renderAgents(<AgentsView source={null} />, agents);

    expect(await screen.findByText('Žiadny zdroj nie je pripojený')).toBeDefined();
  });

  it('reports a failed read and tries again', async () => {
    agents.failure = 'Prehľad sa nedá prečítať.';
    renderAgents(<AgentsView source={null} />, agents);
    await screen.findByText('Prehľad sa nedá prečítať.');
    agents.failure = null;

    click('Skúsiť znova');

    await waitFor(() => {
      expect(screen.getByText('broken')).toBeDefined();
    });
  });

  it('explains that the browser has no overview', () => {
    renderAgents(<AgentsView source={null} />, { bridge: null });

    expect(screen.getByText('Len v aplikácii pre počítač')).toBeDefined();
  });
});
