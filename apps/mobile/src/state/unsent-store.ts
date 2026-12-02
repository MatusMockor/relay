import { create } from 'zustand';
import type { OutgoingMail } from '../compose/outgoing-mail';

export interface UnsentMail {
  readonly id: number;
  readonly mail: OutgoingMail;
}

let sequence = 0;

export const useUnsentMails = create<{ readonly unsent: readonly UnsentMail[] }>(() => ({
  unsent: [],
}));

export const keepUnsent = (mail: OutgoingMail): number => {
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
