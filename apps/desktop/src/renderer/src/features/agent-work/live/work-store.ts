import { type AgentWorkRef, agentWorkKeyOf } from '@relay/shared';
import { create } from 'zustand';
import { NOT_READ, type WorkState } from './work-state';

interface WorkStore {
  readonly key: string | null;
  readonly work: WorkState;
}

const CLOSED: WorkStore = { key: null, work: NOT_READ };

const useWorkStore = create<WorkStore>(() => CLOSED);

export interface WorkSlot {
  open(): void;
  read(): WorkState;
  update(change: (work: WorkState) => WorkState): void;
  close(): void;
}

export const workSlot = (ref: AgentWorkRef): WorkSlot => {
  const key = agentWorkKeyOf(ref);
  const isOpen = () => useWorkStore.getState().key === key;
  return {
    open: () => {
      if (!isOpen()) {
        useWorkStore.setState({ key, work: NOT_READ });
      }
    },
    read: () => (isOpen() ? useWorkStore.getState().work : NOT_READ),
    update: (change) => {
      if (isOpen()) {
        useWorkStore.setState(({ work }) => ({ work: change(work) }));
      }
    },
    close: () => {
      if (isOpen()) {
        useWorkStore.setState(CLOSED);
      }
    },
  };
};

export const useWork = (ref: AgentWorkRef): WorkState => {
  const key = agentWorkKeyOf(ref);
  return useWorkStore((state) => (state.key === key ? state.work : NOT_READ));
};
