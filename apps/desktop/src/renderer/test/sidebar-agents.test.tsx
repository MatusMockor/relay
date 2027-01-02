// @vitest-environment jsdom
import type { AgentOverviewSetup, AgentRunState, AgentSourceKind } from '@relay/shared';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { agentStatusOf } from '../src/features/folders/agent-status';
import { AGENTS, agentsFolder } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub, agentRun, agentSnapshot } from './support/agent-bridge';
import { resetStores } from './support/render-app';
import { currentRows, findRow, panel, press, renderSidebar, row } from './support/render-sidebar';

const CONNECTED: AgentOverviewSetup = {
  config: {
    t3: {
      mcpUrl: 'https://t3.example.test/mcp',
      webUrl: 'https://t3.example.test',
      machineName: null,
    },
    hermes: { baseUrl: 'https://hermes.example.test', signInProvider: 'github' },
    paperclip: {
      connection: { kind: 'direct', baseUrl: 'https://paperclip.example.test' },
      webUrl: null,
    },
  },
  signIn: {
    t3: { status: 'signedIn', expiresAt: null },
    hermes: { status: 'signedIn', expiresAt: null },
  },
};

const runs = (source: AgentSourceKind, ...states: readonly AgentRunState[]) =>
  agentSnapshot({
    source,
    runs: states.map((state) => agentRun({ source, id: `${source}-${state}`, state })),
  });

const statusText = (label: string) => row(label)?.querySelector('.src-state')?.textContent;

describe('agents in the left panel', () => {
  let agents: AgentBridgeStub;

  beforeEach(() => {
    resetStores();
    agents = new AgentBridgeStub();
    agents.setup = CONNECTED;
    agents.overview = [
      runs('t3', 'working', 'needsMe', 'failed', 'done'),
      runs('hermes', 'done', 'working'),
      runs('paperclip', 'working', 'failed'),
    ];
  });
  afterEach(resetStores);

  it('shows the most urgent state of each agent in words', async () => {
    renderSidebar({ agents });
    await waitFor(() => {
      expect(['T3 Code', 'Hermes', 'Paperclip'].map(statusText)).toEqual([
        'Čaká na teba',
        'Pracuje',
        'Zlyhalo',
      ]);
    });
    expect(row('T3 Code')?.title).toBe('T3 Code - Čaká na teba');
  });

  it('follows a change of the state', async () => {
    renderSidebar({ agents });
    await waitFor(() => {
      expect(statusText('Hermes')).toBe('Pracuje');
    });
    act(() => {
      agents.publish({ type: 'source.changed', snapshot: runs('hermes', 'needsMe') });
    });
    await waitFor(() => {
      expect(statusText('Hermes')).toBe('Čaká na teba');
    });
  });

  it('opens all agents or one source and marks only that row', async () => {
    renderSidebar({ agents });
    press(await findRow('Všetci agenti'));
    expect(useUiStore.getState().folder).toEqual(AGENTS);
    expect(currentRows()).toEqual(['Všetci agenti']);
    press(await findRow('Hermes'));
    expect(useUiStore.getState().folder).toEqual(agentsFolder('hermes'));
    expect(currentRows()).toEqual(['Hermes']);
  });

  it('mixes connected and missing sources and leaves out a hidden one', async () => {
    agents.setup = { ...CONNECTED, config: { ...CONNECTED.config, paperclip: null } };
    renderSidebar({ agents, settings: { hiddenSources: ['hermes'] } });
    await waitFor(() => {
      expect(row('Paperclip')?.textContent).toBe('PaperclipPripojiť');
    });
    expect(statusText('T3 Code')).toBe('Čaká na teba');
    expect(row('Hermes')).toBeNull();
    expect(row('Všetci agenti')).not.toBeNull();
  });

  it('leaves out the whole group and asks for nothing when every agent is hidden', async () => {
    renderSidebar({ agents, settings: { hiddenSources: ['t3', 'hermes', 'paperclip'] } });
    await findRow('Pošta');
    expect(panel().queryByRole('button', { name: 'Agenti' })).toBeNull();
    expect(agents.watching).toBe(0);
  });

  it('says why a source without a running task cannot be read', () => {
    expect(agentStatusOf([agentSnapshot({ source: 't3', status: 'offline' })], 't3')?.full).toBe(
      'Nedostupné',
    );
    expect(
      agentStatusOf([agentSnapshot({ source: 'hermes', status: 'signInRequired' })], 'hermes')
        ?.full,
    ).toBe('Treba sa prihlásiť');
    expect(agentStatusOf([runs('t3', 'done')], 't3')).toBeNull();
    expect(agentStatusOf([], 'paperclip')).toBeNull();
  });
});
