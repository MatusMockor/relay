import { openKeyOf } from '../../state/open-item';
import type { UiState } from '../../state/ui-store';

type ListState = Pick<UiState, 'folder' | 'openThreadId' | 'openConversationId'>;

export const showsRowList = (state: ListState): boolean =>
  openKeyOf(state) === null && (state.folder.kind === 'next' || state.folder.kind === 'agents');
