// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentRunDetail } from '../src/features/agents/AgentRunDetail';
import { AgentsView } from '../src/features/agents/AgentsView';
import { runListOf } from '../src/features/agents/run-groups';
import { AGENTS, agentsFolder } from '../src/state/folders';
import { setUi, useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub, agentRun, agentSnapshot } from './support/agent-bridge';
import { agentsFixture } from './support/agents-fixture';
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

const press = (key: string, target: Element = document.body) => {
  act(() => {
    fireEvent.keyDown(target, { key });
  });
};

const row = (name: string) => screen.getByRole('option', { name: new RegExp(name) });

const titles = () =>
  screen.getAllByRole('option').map((option) => option.querySelector('.subj')?.textContent);

const selected = () =>
  screen.getByRole('option', { selected: true }).querySelector('.subj')?.textContent;

describe('agents view', () => {
  let agents: AgentBridgeStub;

  beforeEach(() => {
    resetStores();
    setUi({ folder: AGENTS });
    agents = new AgentBridgeStub();
    agents.overview = agentsFixture();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetStores();
  });

  it('puts what waits for the owner first and the newest on top', async () => {
    renderAgents(<AgentsView source={null} />, agents);
    await screen.findByRole('listbox', { name: 'Úlohy agentov' });

    expect(screen.getAllByRole('group').map((group) => group.getAttribute('aria-label'))).toEqual([
      'Čaká na teba',
      'Zlyhalo',
      'Pracuje',
      'Dokončené',
    ]);
    expect(titles()).toEqual(['newer-question', 'older-question', 'broken', 'busy', 'done']);
  });

  it('shows only the chosen source and keeps the tabs in step with the folder', async () => {
    renderAgents(<AgentsView source="paperclip" />, agents);
    await screen.findByRole('listbox');

    expect(titles()).toEqual(['newer-question', 'broken']);
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Paperclip');
    act(() => {
      fireEvent.click(screen.getByRole('tab', { name: 'T3 Code' }));
    });
    expect(useUiStore.getState().folder).toEqual(agentsFolder('t3'));
    act(() => {
      fireEvent.click(screen.getByRole('tab', { name: 'Všetci' }));
    });
    expect(useUiStore.getState().folder).toEqual(AGENTS);
  });

  it('selects with a click and opens with a double click', async () => {
    const opened = renderAgents(<AgentsView source={null} />, agents);
    await screen.findByRole('listbox');
    expect(selected()).toBe('newer-question');

    act(() => {
      fireEvent.click(row('older-question'));
    });
    expect(useUiStore.getState().agentRunKey).toBe('t3:older-question');
    expect(selected()).toBe('older-question');
    expect(opened).toEqual([]);

    act(() => {
      fireEvent.doubleClick(row('older-question'));
    });
    expect(opened).toEqual(['https://t3.example.test/older-question']);
  });

  it('moves with the arrows, stops at both ends and opens with Enter', async () => {
    const opened = renderAgents(<AgentsView source={null} />, agents);
    await screen.findByRole('listbox');

    press('ArrowUp');
    expect(selected()).toBe('newer-question');
    press('ArrowDown');
    expect(selected()).toBe('older-question');
    expect(screen.getByRole('listbox').getAttribute('aria-activedescendant')).toBe(
      row('older-question').id,
    );
    press('Enter');
    expect(opened).toEqual(['https://t3.example.test/older-question']);
    ['j', 'ArrowDown', 'ArrowDown', 'ArrowDown'].forEach((key) => {
      press(key);
    });
    expect(selected()).toBe('done');
    press('k');
    expect(selected()).toBe('busy');
  });

  it('leaves Enter to a focused button and says when a run has no address', async () => {
    const opened = renderAgents(<AgentsView source={null} />, agents);
    await screen.findByRole('listbox');

    press('Enter', screen.getByRole('button', { name: 'Obnoviť' }));
    act(() => {
      fireEvent.doubleClick(row('broken'));
    });
    expect(opened).toEqual([]);
  });

  it('keeps the selection when newer runs arrive', async () => {
    renderAgents(<AgentsView source={null} />, agents);
    await screen.findByRole('listbox');
    act(() => {
      fireEvent.click(row('older-question'));
    });

    act(() => {
      agents.publish({
        type: 'source.changed',
        snapshot: agentSnapshot({
          source: 'hermes',
          runs: [agentRun({ source: 'hermes', id: 'fresh', state: 'needsMe' })],
        }),
      });
    });

    await screen.findByText('fresh');
    expect(titles()[0]).toBe('fresh');
    expect(selected()).toBe('older-question');
  });

  it('keeps showing the first run until the owner moves or it is gone', async () => {
    const publish = (...ids: string[]) => {
      act(() => {
        agents.publish({
          type: 'source.changed',
          snapshot: agentSnapshot({
            source: 'paperclip',
            runs: ids.map((id, index) =>
              agentRun({
                source: 'paperclip',
                id,
                state: 'needsMe',
                updatedAt: `2026-12-29T1${String(index)}:00:00.000Z`,
              }),
            ),
          }),
        });
      });
    };
    renderAgents(
      <>
        <AgentsView source={null} />
        <AgentRunDetail />
      </>,
      agents,
    );
    await screen.findByRole('region', { name: 'newer-question' });

    publish('newer-question', 'fresh');
    await screen.findByRole('option', { name: /fresh/ });
    expect(titles().slice(0, 2)).toEqual(['fresh', 'newer-question']);
    expect(selected()).toBe('newer-question');
    expect(screen.getByRole('region', { name: 'newer-question' })).toBeDefined();

    press('ArrowUp');
    expect(selected()).toBe('fresh');
    expect(screen.getByRole('region', { name: 'fresh' })).toBeDefined();

    publish('newest');
    await screen.findByRole('region', { name: 'newest' });
    expect(selected()).toBe('newest');
  });

  it('sorts the runs of one overview once for the list and the detail', () => {
    const overview = agentsFixture();
    const list = runListOf(overview, ['t3', 'paperclip']);

    expect(runListOf(overview, ['t3', 'paperclip'])).toBe(list);
    expect(runListOf(overview, ['t3']).runs.map(({ id }) => id)).toEqual([
      'older-question',
      'busy',
      'done',
    ]);
    expect(runListOf(agentsFixture(), ['t3', 'paperclip'])).not.toBe(list);
  });

  it('neither shows nor offers a hidden source', async () => {
    renderAgents(<AgentsView source={null} />, {
      bridge: agents.bridge,
      hiddenSources: ['paperclip'],
    });
    await screen.findByText('busy');

    expect(screen.queryByText('broken')).toBeNull();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Všetci',
      'T3 Code',
      'Hermes',
    ]);
  });

  it('reads nothing when every source is hidden', async () => {
    renderAgents(<AgentsView source={null} />, {
      bridge: agents.bridge,
      hiddenSources: ['t3', 'hermes', 'paperclip'],
    });

    await screen.findByText('Všetky zdroje agentov sú skryté');
    expect(agents.watching).toBe(0);
    click('Spravovať zdroje');
    expect(useUiStore.getState().folder).toEqual({ kind: 'sources' });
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

  it('refreshes on request and says when nothing runs', async () => {
    renderAgents(<AgentsView source={null} />, agents);
    await screen.findByText('broken');
    agents.overview = (['t3', 'hermes', 'paperclip'] as const).map((source) =>
      agentSnapshot({ source }),
    );

    click('Obnoviť');

    await screen.findByText('Nič nebeží a nič na teba nečaká');
    expect(agents.refreshes).toBe(1);
  });

  it('waits for the first answer of every source before it says there is nothing', async () => {
    agents.overview = [agentSnapshot({ source: 't3' })];
    renderAgents(<AgentsView source={null} />, agents);

    expect(await screen.findByText('Načítavam agentov')).toBeDefined();
    await screen.findByText(/^Aktualizované o /);
    expect(screen.queryByText('Nič nebeží a nič na teba nečaká')).toBeNull();
  });

  it('offers to connect when nothing is connected', async () => {
    agents.overview = (['t3', 'hermes', 'paperclip'] as const).map((source) =>
      agentSnapshot({ source, status: 'notConfigured' }),
    );
    renderAgents(<AgentsView source={null} />, agents);

    await screen.findByText('Žiadny agent nie je pripojený');
    click('Pripojiť');
    expect(useUiStore.getState().folder).toEqual({ kind: 'sources' });
  });

  it('offers to connect the chosen source', async () => {
    agents.overview = [agentSnapshot({ source: 'hermes', status: 'notConfigured' })];
    renderAgents(<AgentsView source="hermes" />, agents);

    await screen.findByText('Hermes nie je pripojený');
    click('Pripojiť Hermes');
    expect(useUiStore.getState().overlay).toMatchObject({ kind: 'settings', section: 'hermes' });
  });

  it('tries an unreachable source again', async () => {
    agents.overview = [agentSnapshot({ source: 't3', status: 'offline', detail: 'Neodpovedá.' })];
    renderAgents(<AgentsView source="t3" />, agents);
    await screen.findByText('Úlohy sa nepodarilo načítať');
    agents.overview = agentsFixture();

    click('Skúsiť znova');

    expect(await screen.findByText('busy')).toBeDefined();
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
