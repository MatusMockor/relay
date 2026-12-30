import { create } from 'zustand';
import { forgetReturned, readReturned, type ReturnedSend } from './returned-sends';

interface ReturnedState {
  readonly returned: readonly ReturnedSend[];
  readonly hidden: ReadonlySet<string>;
}

const NOT_LOADED: ReturnedState = { returned: [], hidden: new Set() };

export const useReturnedStore = create<ReturnedState>(() => NOT_LOADED);

export const loadReturned = (): void => {
  useReturnedStore.setState({ returned: readReturned() });
};

export const forgetLoadedReturned = (): void => {
  useReturnedStore.setState(NOT_LOADED);
};

export const settleReturned = (isSettled: (send: ReturnedSend) => boolean): void => {
  const { returned } = useReturnedStore.getState();
  const settled = returned.filter(isSettled);
  if (settled.length === 0) {
    return;
  }
  forgetReturned(new Set(settled.map(({ id }) => id)));
  useReturnedStore.setState({ returned: returned.filter((send) => !settled.includes(send)) });
};

export const closeReturned = (sends: readonly ReturnedSend[]): void => {
  const kept = sends.filter(({ uncertain, draftId }) => uncertain && draftId !== null);
  useReturnedStore.setState(({ hidden }) => ({
    hidden: new Set([...hidden, ...kept.map(({ id }) => id)]),
  }));
  settleReturned((send) => sends.includes(send) && !kept.includes(send));
};
