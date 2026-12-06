import { create } from 'zustand';
import type { MobileOutgoingMail } from '../compose/outgoing-mail';

export interface UnsentMail {
  readonly id: number;
  readonly mail: MobileOutgoingMail;
}

let sequence = 0;

export const useUnsentMails = create<{ readonly unsent: readonly UnsentMail[] }>(() => ({
  unsent: [],
}));

export const keepUnsent = (mail: MobileOutgoingMail): number => {
  sequence += 1;
  const entry: UnsentMail = { id: sequence, mail };
  useUnsentMails.setState(({ unsent }) => ({ unsent: [...unsent, entry] }));
  return entry.id;
};

export const dropUnsent = (id: number): void => {
  useUnsentMails.setState(({ unsent }) => ({
    unsent: unsent.filter((entry) => entry.id !== id),
  }));
};

export const resetUnsentMails = (): void => {
  useUnsentMails.setState({ unsent: [] });
};
