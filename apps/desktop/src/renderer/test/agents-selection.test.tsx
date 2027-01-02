// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentRunDetail } from '../src/features/agents/AgentRunDetail';
import { AgentsView } from '../src/features/agents/AgentsView';
import { runListOf } from '../src/features/agents/run-groups';
import { AGENTS } from '../src/state/folders';
import { setUi } from '../src/state/ui-store';
import { AgentBridgeStub, agentRun, agentSnapshot } from './support/agent-bridge';
import { agentsFixture } from './support/agents-fixture';
import { renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

const press = (key: string) => {
  act(() => {
    fireEvent.keyDown(document.body, { key });
  });
};

const row = (name: string) => screen.getByRole('option', { name: new RegExp(name) });

const titles = () =>
  screen.getAllByRole('option').map((option) => option.querySelector('.subj')?.textContent);

const selected = () =>
  screen.getByRole('option', { selected: true }).querySelector('.subj')?.textContent;

describe('selection in the agents view', () => {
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
          runs: [
            agentRun({
              source: 'hermes',
              id: 'fresh',
              state: 'needsMe',
              need: {
                kind: 'question',
                text: 'Ktorú farbu použiť?',
                expiresAt: '2026-12-29T10:05:00.000Z',
              },
            }),
          ],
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
                urgent: true,
                updatedAt: `2026-12-29T1${String(ids.length - index)}:00:00.000Z`,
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
    await screen.findByRole('region', { name: 'older-question' });
    expect(selected()).toBe('older-question');
  });

  it('follows the first run until every source was read once', async () => {
    const question = (source: 't3' | 'hermes' | 'paperclip', hour: string) =>
      agentSnapshot({
        source,
        runs: [
          agentRun({
            source,
            id: `${source}-question`,
            state: 'needsMe',
            updatedAt: `2026-12-29T${hour}:00:00.000Z`,
          }),
        ],
      });
    const publish = async (source: 't3' | 'hermes' | 'paperclip', hour: string) => {
      act(() => {
        agents.publish({ type: 'source.changed', snapshot: question(source, hour) });
      });
      await waitFor(() => {
        expect(titles()[0]).toBe(`${source}-question`);
      });
    };
    agents.overview = [question('paperclip', '07')];
    renderAgents(<AgentsView source={null} />, agents);
    await screen.findByRole('listbox');
    expect(selected()).toBe('paperclip-question');

    await publish('hermes', '06');
    expect(selected()).toBe('hermes-question');
    await publish('t3', '05');
    expect(selected()).toBe('t3-question');

    await publish('paperclip', '04');
    expect(selected()).toBe('t3-question');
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
});
