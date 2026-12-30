import { demoChatIds } from '@relay/client/demo';
import { describe, expect, it } from 'vitest';
import type { SourceConnections } from '../src/features/connect/source-connection';
import { folderForDigit, type SourcesState } from '../src/features/keyboard/source-keys';
import {
  AGENTS,
  agentsFolder,
  chatWorkspaceFolder,
  DISCORD_HOME,
  INBOX,
  NEXT,
  SOURCES,
} from '../src/state/folders';

const CONNECTED: SourceConnections = {
  slack: 'connected',
  discord: 'connected',
  t3: 'connected',
  hermes: 'connected',
  paperclip: 'connected',
  mail: 'connected',
};

const state = (input: Partial<SourcesState> = {}): SourcesState => ({
  connections: CONNECTED,
  hidden: [],
  workspaces: [{ id: demoChatIds.acme }],
  ...input,
});

describe('folderForDigit', () => {
  it('follows the order of the left panel', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => folderForDigit(digit, state()))).toEqual([
      NEXT,
      chatWorkspaceFolder(demoChatIds.acme),
      DISCORD_HOME,
      AGENTS,
      agentsFolder('t3'),
      agentsFolder('hermes'),
      agentsFolder('paperclip'),
      INBOX,
      SOURCES,
    ]);
  });

  it('leaves zero alone', () => {
    expect(folderForDigit(0, state())).toBeNull();
  });

  it('opens the sources page for a source that is hidden or not connected', () => {
    expect(folderForDigit(8, state({ hidden: ['mail'] }))).toEqual(SOURCES);
    const connections: SourceConnections = { ...CONNECTED, hermes: 'missing' };
    expect(folderForDigit(6, state({ connections }))).toEqual(SOURCES);
    expect(folderForDigit(2, state({ workspaces: [] }))).toEqual(SOURCES);
  });
});
