import { isMailFolder } from '../../state/folders';
import { openKeyOf } from '../../state/open-item';
import type { UiState } from '../../state/ui-store';

export type KeyPlace = 'mail' | 'conversation' | 'agentWork' | 'other';

type PlaceState = Pick<UiState, 'folder' | 'openThreadId' | 'openConversationId'>;

export const keyPlaceOf = (state: PlaceState): KeyPlace => {
  const { folder } = state;
  if (state.openThreadId !== null) {
    return 'mail';
  }
  if (state.openConversationId !== null || folder.kind === 'chatConversation') {
    return 'conversation';
  }
  if (folder.kind === 'agentRun') {
    return 'agentWork';
  }
  return isMailFolder(folder) || folder.kind === 'unified' || folder.kind === 'chatWorkspace'
    ? 'mail'
    : 'other';
};

export const cyclesSplits = (state: PlaceState): boolean =>
  keyPlaceOf(state) === 'mail' && (openKeyOf(state) !== null || isMailFolder(state.folder));
