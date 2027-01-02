import type { AgentWorkSourceKind } from '@relay/shared';
import type { ReadingPlace } from './reading-place';
import type { WorkState } from './work-state';

export const MAX_REMEMBERED = 8;

export interface RememberedWork {
  readonly key: string;
  readonly source: AgentWorkSourceKind;
  readonly work: WorkState;
  readonly place: ReadingPlace | null;
}

export type WorkMemory = readonly RememberedWork[];

export const withoutWork = (memory: WorkMemory, key: string): WorkMemory =>
  memory.filter((remembered) => remembered.key !== key);

export const withWork = (memory: WorkMemory, left: RememberedWork): WorkMemory =>
  [left, ...withoutWork(memory, left.key)].slice(0, MAX_REMEMBERED);

export const withoutSource = (memory: WorkMemory, source: AgentWorkSourceKind): WorkMemory =>
  memory.filter((remembered) => remembered.source !== source);

export const recalled = (memory: WorkMemory, key: string): RememberedWork | null =>
  memory.find((remembered) => remembered.key === key) ?? null;
