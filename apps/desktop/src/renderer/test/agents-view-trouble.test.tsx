// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentsView } from '../src/features/agents/AgentsView';
import { AGENTS } from '../src/state/folders';
import { setUi, useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub, agentRun, agentSnapshot, outdated } from './support/agent-bridge';
import { agentsFixture } from './support/agents-fixture';
import { renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

const row = (name: string) => screen.getByRole('option', { name: new RegExp(name) });

const titles = () =>
  screen.getAllByRole('option').map((option) => option.querySelector('.subj')?.textContent);

describe('troubled sources in the agents view', () => {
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

  it('names a source that needs a sign-in and leads to its settings', async () => {
    renderAgents(<AgentsView source={null} />, agents);

    const strip = await screen.findByRole('status', { name: 'Hermes: Treba sa prihlásiť' });
    expect(strip.textContent).toContain('Prihlásenie vypršalo.');
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Prihlásiť Hermes' }));
    });

    expect(useUiStore.getState().overlay).toMatchObject({ kind: 'settings', section: 'agents' });
  });

  it('marks the last known runs of an unreachable source as old', async () => {
    renderAgents(<AgentsView source={null} />, agents);
    await screen.findByText('broken');

    act(() => {
      agents.publish({
        type: 'source.changed',
        snapshot: outdated(
          agentSnapshot({
            source: 't3',
            detail: 'Neodpovedá.',
            runs: [agentRun({ source: 't3', id: 'busy' })],
          }),
        ),
      });
    });

    await screen.findByRole('status', { name: 'T3 Code: Nedostupné' });
    expect(within(row('busy')).getByText('Staršie údaje')).toBeDefined();
    expect(within(row('broken')).queryByText('Staršie údaje')).toBeNull();
  });

  it('says which machine of a connected source is missing and marks only its runs', async () => {
    agents.overview = [
      agentSnapshot({
        source: 't3',
        detail: 'Nedostupné stroje: Notebook.',
        runs: [
          agentRun({ source: 't3', id: 'here', machine: 'Linux' }),
          agentRun({
            source: 't3',
            id: 'away',
            state: 'needsMe',
            machine: 'Notebook',
            outdatedSince: '2026-12-29T09:30:00.000Z',
          }),
        ],
      }),
    ];
    renderAgents(<AgentsView source="t3" />, agents);

    const note = await screen.findByRole('status', { name: 'T3 Code: upozornenie' });
    expect(note.textContent).toContain('Nedostupné stroje: Notebook.');
    expect(titles()).toEqual(['away', 'here']);
    expect(within(row('away')).getByText('Staršie údaje')).toBeDefined();
    expect(within(row('here')).queryByText('Staršie údaje')).toBeNull();
  });
});
