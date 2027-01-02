import {
  type AgentWorkDetail,
  type AgentWorkRef,
  agentWorkKeyOf,
  type AgentWorkSourceKind,
} from '@relay/shared';
import { useMemo } from 'react';
import { create } from 'zustand';
import type { ReadingPlace } from './reading-place';
import {
  recalled,
  type RememberedWork,
  withoutSource,
  withoutWork,
  withWork,
  type WorkMemory,
} from './work-memory';
import { leftWork, NOT_READ, type WorkState } from './work-state';

interface OpenWork extends RememberedWork {
  readonly forgotten: number;
  readonly endShown: boolean;
}

interface WorkStore {
  readonly open: OpenWork | null;
  readonly memory: WorkMemory;
}

const EMPTY: WorkStore = { open: null, memory: [] };

const useWorkStore = create<WorkStore>(() => EMPTY);

const knownWork = ({ open, memory }: WorkStore, key: string): RememberedWork | null =>
  open?.key === key ? open : recalled(memory, key);

const afterLeaving = ({ open, memory }: WorkStore, at: string): WorkMemory => {
  const work = open === null ? null : leftWork(open.work, at);
  if (open === null || work === null) {
    return memory;
  }
  const { key, source, place } = open;
  return withWork(memory, { key, source, work, place });
};

export interface WorkSlot {
  open(at: string): void;
  read(): WorkState;
  update(change: (work: WorkState) => WorkState): void;
  close(at: string): void;
}

export const workSlot = (ref: AgentWorkRef): WorkSlot => {
  const key = agentWorkKeyOf(ref);
  const { source } = ref;
  const isOpen = () => useWorkStore.getState().open?.key === key;
  return {
    open: (at) => {
      if (isOpen()) {
        return;
      }
      useWorkStore.setState((state) => {
        const known = recalled(state.memory, key) ?? { work: NOT_READ, place: null };
        const others = { open: state.open, memory: withoutWork(state.memory, key) };
        return {
          open: {
            key,
            source,
            work: known.work,
            place: known.place,
            forgotten: 0,
            endShown: known.place === null,
          },
          memory: afterLeaving(others, at),
        };
      });
    },
    read: () => (isOpen() ? (useWorkStore.getState().open?.work ?? NOT_READ) : NOT_READ),
    update: (change) => {
      useWorkStore.setState(({ open }) =>
        open?.key === key ? { open: { ...open, work: change(open.work) } } : {},
      );
    },
    close: (at) => {
      if (isOpen()) {
        useWorkStore.setState((state) => ({ open: null, memory: afterLeaving(state, at) }));
      }
    },
  };
};

export const useWork = (ref: AgentWorkRef): WorkState => {
  const key = agentWorkKeyOf(ref);
  return useWorkStore((state) => knownWork(state, key)?.work ?? NOT_READ);
};

export const useSourceKeyOf = (ref: AgentWorkRef): string | null => {
  const key = agentWorkKeyOf(ref);
  return useWorkStore((state) => knownWork(state, key)?.work.detail?.sourceKey ?? null);
};

export const useTimesForgotten = (ref: AgentWorkRef): number => {
  const key = agentWorkKeyOf(ref);
  return useWorkStore(({ open }) => (open?.key === key ? open.forgotten : 0));
};

export const useEndWasShown = (ref: AgentWorkRef): boolean => {
  const key = agentWorkKeyOf(ref);
  return useWorkStore(({ open }) => open?.key === key && open.endShown);
};

export const noteEndShown = (ref: AgentWorkRef): void => {
  const key = agentWorkKeyOf(ref);
  useWorkStore.setState((state) =>
    state.open?.key === key && !state.open.endShown
      ? { open: { ...state.open, endShown: true } }
      : state,
  );
};

export const readingPlaceOf = (ref: AgentWorkRef): ReadingPlace | null =>
  knownWork(useWorkStore.getState(), agentWorkKeyOf(ref))?.place ?? null;

export const keepReadingPlace = (
  ref: AgentWorkRef,
  sourceKey: string,
  place: ReadingPlace,
): void => {
  const key = agentWorkKeyOf(ref);
  useWorkStore.setState(({ open }) =>
    open?.key === key && open.work.detail?.sourceKey === sourceKey
      ? { open: { ...open, place } }
      : {},
  );
};

export const forgetWorkOf = (source: AgentWorkSourceKind): void => {
  useWorkStore.setState(({ open, memory }) => ({
    open:
      open?.source === source
        ? { ...open, work: NOT_READ, place: null, forgotten: open.forgotten + 1, endShown: true }
        : open,
    memory: withoutSource(memory, source),
  }));
};

export const resetWorkMemory = (): void => {
  useWorkStore.setState(EMPTY);
};

export const useDetailsInMemory = (): readonly AgentWorkDetail[] => {
  const open = useWorkStore((state) => state.open?.work.detail ?? null);
  const memory = useWorkStore((state) => state.memory);
  return useMemo(
    () => [
      ...(open === null ? [] : [open]),
      ...memory.flatMap(({ work }) => (work.detail === null ? [] : [work.detail])),
    ],
    [memory, open],
  );
};
