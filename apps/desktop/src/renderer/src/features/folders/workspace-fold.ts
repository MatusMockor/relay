import type { ChatConnectionId } from '@relay/shared';
import { toggleCollapsed, useUiStore } from '../../state/ui-store';
import { openWorkspaceOf } from './open-source';

export const keptOpenKey = (connectionId: ChatConnectionId): string =>
  `kept-open:chat:${connectionId}`;

export interface WorkspaceFold {
  readonly selected: boolean;
  readonly kept: boolean;
  readonly unfolded: boolean;
  readonly toggleKept: () => void;
}

export const useWorkspaceFold = (connectionId: ChatConnectionId): WorkspaceFold => {
  const key = keptOpenKey(connectionId);
  const selected = useUiStore((state) => openWorkspaceOf(state.folder) === connectionId);
  const kept = useUiStore((state) => state.collapsed[key] === true);
  return {
    selected,
    kept,
    unfolded: selected || kept,
    toggleKept: () => {
      toggleCollapsed(key);
    },
  };
};
