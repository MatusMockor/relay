import type { Folder } from '../../state/folders';

export type RightPanelContent = 'next' | 'agentRun' | 'mail' | 'none';

export interface RightPanelPlace {
  readonly folder: Folder;
  readonly openThreadId: string | null;
  readonly openConversationId: string | null;
}

const WITHOUT_PANEL: readonly Folder['kind'][] = ['sources', 'discord', 'discordHome'];

export const rightPanelContentOf = (folder: Folder): RightPanelContent => {
  if (folder.kind === 'next') {
    return 'next';
  }
  if (folder.kind === 'agents') {
    return 'agentRun';
  }
  return WITHOUT_PANEL.includes(folder.kind) ? 'none' : 'mail';
};

export const rightPanelContentAt = (place: RightPanelPlace): RightPanelContent => {
  if (place.openThreadId !== null || place.openConversationId !== null) {
    return 'mail';
  }
  return rightPanelContentOf(place.folder);
};
