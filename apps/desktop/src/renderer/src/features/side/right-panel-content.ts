import type { Folder } from '../../state/folders';

export type RightPanelContent = 'next' | 'agentRun' | 'agentWork' | 'agentTalk' | 'mail' | 'none';

export interface RightPanelPlace {
  readonly folder: Folder;
  readonly openThreadId: string | null;
  readonly openConversationId: string | null;
}

const WITHOUT_OWN_CONTENT: readonly Folder['kind'][] = [
  'sources',
  'discord',
  'discordHome',
  'chatWorkspace',
  'chatConversation',
];

export const rightPanelContentOf = (folder: Folder): RightPanelContent => {
  if (folder.kind === 'next') {
    return 'next';
  }
  if (folder.kind === 'agents') {
    return 'agentRun';
  }
  if (folder.kind === 'agentRun') {
    return folder.ref.source === 'hermes' ? 'agentTalk' : 'agentWork';
  }
  return WITHOUT_OWN_CONTENT.includes(folder.kind) ? 'none' : 'mail';
};

export const rightPanelContentAt = (place: RightPanelPlace): RightPanelContent => {
  if (place.openThreadId !== null) {
    return 'mail';
  }
  if (place.openConversationId !== null) {
    return 'none';
  }
  return rightPanelContentOf(place.folder);
};
