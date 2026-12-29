import { create } from 'zustand';
import { forgetReturned, readReturned, type ReturnedSend } from './returned-sends';

interface ReturnedState {
  readonly returned: readonly ReturnedSend[];
}

export const useReturnedStore = create<ReturnedState>(() => ({ returned: [] }));

export const loadReturned = (): void => {
  useReturnedStore.setState({ returned: readReturned() });
};

export const forgetLoadedReturned = (): void => {
  useReturnedStore.setState({ returned: [] });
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
