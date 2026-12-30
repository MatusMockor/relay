import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { agentAttention } from '../src/features/agents/agent-attention';
import { findRun, runKeyOf } from '../src/features/agents/run-key';
import { selectFolder } from '../src/features/mail/navigation';
import { rightPanelContentAt, rightPanelContentOf } from '../src/features/side/right-panel-content';
import {
  AGENTS,
  agentsFolder,
  DISCORD_HOME,
  folderKey,
  INBOX,
  NEXT,
  sameFolder,
  SOURCES,
  UNIFIED,
} from '../src/state/folders';
import { INITIAL_UI, useUiStore } from '../src/state/ui-store';
import { agentRun, agentSnapshot } from './support/agent-bridge';

const run = agentRun({ source: 't3', id: 'a', state: 'working' });

const OVERVIEW = [
  agentSnapshot({
    source: 't3',
    runs: [run, agentRun({ source: 't3', id: 'b', state: 'failed' })],
  }),
  agentSnapshot({
    source: 'hermes',
    runs: [agentRun({ source: 'hermes', id: 'a', state: 'needsMe' })],
  }),
  agentSnapshot({
    source: 'paperclip',
    runs: [agentRun({ source: 'paperclip', id: 'a', state: 'done' })],
  }),
];

describe('hub folders', () => {
  beforeEach(() => {
    useUiStore.setState(INITIAL_UI);
  });
  afterEach(() => {
    useUiStore.setState(INITIAL_UI);
  });

  it('starts on Na rade and tells every new folder apart', () => {
    const folders = [
      NEXT,
      SOURCES,
      DISCORD_HOME,
      AGENTS,
      agentsFolder('t3'),
      agentsFolder('hermes'),
    ];

    expect(INITIAL_UI.folder).toEqual(NEXT);
    expect(new Set(folders.map(folderKey)).size).toBe(folders.length);
    expect(sameFolder(AGENTS, agentsFolder(null))).toBe(true);
  });

  it('keeps the selected run inside one folder and the selected row of Na rade everywhere', () => {
    useUiStore.setState({ folder: AGENTS, agentRunKey: runKeyOf(run), nextKey: 'x' });

    selectFolder(AGENTS);
    expect(useUiStore.getState().agentRunKey).toBe('t3:a');
    selectFolder(agentsFolder('hermes'));
    expect(useUiStore.getState()).toMatchObject({ agentRunKey: null, nextKey: 'x' });
  });

  it('finds a run by its key across sources with the same id', () => {
    expect(findRun(OVERVIEW, 't3:a')).toEqual(run);
    expect(findRun(OVERVIEW, 'hermes:b')).toBeNull();
    expect(findRun(OVERVIEW, null)).toBeNull();
  });

  it('reports the most urgent state of a source', () => {
    expect(agentAttention(OVERVIEW, null)).toBe('needsMe');
    expect(agentAttention(OVERVIEW, 't3')).toBe('failed');
    expect(agentAttention(OVERVIEW, 'paperclip')).toBeNull();
    expect(agentAttention([], 't3')).toBeNull();
  });

  it('chooses the right panel by the folder and by what is open', () => {
    expect([NEXT, AGENTS, INBOX, UNIFIED, SOURCES, DISCORD_HOME].map(rightPanelContentOf)).toEqual([
      'next',
      'agentRun',
      'mail',
      'mail',
      'none',
      'none',
    ]);
    expect(
      rightPanelContentAt({ folder: NEXT, openThreadId: 'thread', openConversationId: null }),
    ).toBe('mail');
  });
});
