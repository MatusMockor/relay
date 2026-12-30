import type { ChatConnection, SourceKey } from '@relay/shared';
import {
  AGENTS,
  agentsFolder,
  chatWorkspaceFolder,
  DISCORD_HOME,
  type Folder,
  INBOX,
  NEXT,
  SOURCES,
} from '../../state/folders';
import type { SourceConnections } from '../connect/source-connection';

export interface SourcesState {
  readonly connections: SourceConnections;
  readonly hidden: readonly SourceKey[];
  readonly workspaces: readonly Pick<ChatConnection, 'id'>[];
}

interface MainSource {
  readonly label: string;
  readonly source: SourceKey | null;
  readonly folder: (state: SourcesState) => Folder;
}

const workspaceOf = ({ workspaces }: SourcesState): Folder => {
  const [first] = workspaces;
  return first === undefined ? SOURCES : chatWorkspaceFolder(first.id);
};

export const MAIN_SOURCES: readonly MainSource[] = [
  { label: 'Na rade', source: null, folder: () => NEXT },
  { label: 'Slack', source: 'slack', folder: workspaceOf },
  { label: 'Discord', source: 'discord', folder: () => DISCORD_HOME },
  { label: 'Všetci agenti', source: null, folder: () => AGENTS },
  { label: 'T3 Code', source: 't3', folder: () => agentsFolder('t3') },
  { label: 'Hermes', source: 'hermes', folder: () => agentsFolder('hermes') },
  { label: 'Paperclip', source: 'paperclip', folder: () => agentsFolder('paperclip') },
  { label: 'Pošta', source: 'mail', folder: () => INBOX },
  { label: 'Zdroje', source: null, folder: () => SOURCES },
];

export const folderForDigit = (digit: number, state: SourcesState): Folder | null => {
  const target = MAIN_SOURCES[digit - 1];
  if (target === undefined) {
    return null;
  }
  const { source } = target;
  if (
    source !== null &&
    (state.hidden.includes(source) || state.connections[source] !== 'connected')
  ) {
    return SOURCES;
  }
  return target.folder(state);
};
