import type { AgentSourceKind } from '@relay/shared';
import { type Folder, openAgentWorkOf } from '../../state/folders';
import { setUi, useUiStore } from '../../state/ui-store';
import { ignoreHeldEnter } from '../search/held-enter';

export const NEW_WORK_TITLE = 'Nová práca';

export const workSourceOf = (folder: Folder): AgentSourceKind | null =>
  folder.kind === 'agents' ? folder.source : (openAgentWorkOf(folder)?.source ?? null);

export const openNewWork = (source: AgentSourceKind | null): void => {
  ignoreHeldEnter();
  setUi({ overlay: { kind: 'newWork', source } });
};

export const closeNewWork = (): void => {
  setUi({ overlay: null });
};

export const isNewWorkOpen = (): boolean => useUiStore.getState().overlay?.kind === 'newWork';
