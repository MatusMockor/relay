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
  readonly kept: boolean;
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
  const work = open?.kept === true ? leftWork(open.work, at) : null;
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
        const memory = afterLeaving(state, at);
        const { work, place } = recalled(memory, key) ?? { work: NOT_READ, place: null };
        return {
          open: { key, source, work, place, kept: true },
          memory: withoutWork(memory, key),
        };
      });
    },
    read: () => (isOpen() ? (useWorkStore.getState().open?.work ?? NOT_READ) : NOT_READ),
    update: (change) => {
      useWorkStore.setState(({ open }) => {
        if (open?.key !== key) {
          return {};
        }
        const work = change(open.work);
        return { open: { ...open, work, kept: open.kept || work.fresh } };
      });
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

export const readingPlaceOf = (ref: AgentWorkRef): ReadingPlace | null =>
  knownWork(useWorkStore.getState(), agentWorkKeyOf(ref))?.place ?? null;

export const keepReadingPlace = (ref: AgentWorkRef, place: ReadingPlace): void => {
  const key = agentWorkKeyOf(ref);
  useWorkStore.setState(({ open }) => (open?.key === key ? { open: { ...open, place } } : {}));
};

export const forgetWorkOf = (source: AgentWorkSourceKind): void => {
  useWorkStore.setState(({ open, memory }) => ({
    open:
      open?.source === source
        ? { ...open, kept: false, work: { ...open.work, fresh: false } }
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
