import type { AccountId, RecoveryCopy } from '@relay/shared';
import { create } from 'zustand';
import type { RecoveryCopies } from '../../../platform/recovery-copies';

export interface AskedMail {
  readonly subject: string;
  readonly open: () => void;
}

interface RecoveredState {
  readonly copies: readonly RecoveryCopy[] | null;
  readonly hidden: ReadonlySet<string>;
  readonly asked: AskedMail | null;
}

const NOT_LOADED: RecoveredState = { copies: null, hidden: new Set(), asked: null };

export const useRecoveredStore = create<RecoveredState>(() => NOT_LOADED);

export const loadRecovered = async (stored: RecoveryCopies): Promise<void> => {
  const copies = await stored.list().catch(() => []);
  useRecoveredStore.setState({ copies });
};

export const forgetLoadedRecovered = (): void => {
  useRecoveredStore.setState(NOT_LOADED);
};

export const hideRecovered = (id: string): void => {
  useRecoveredStore.setState(({ hidden }) => ({ hidden: new Set([...hidden, id]) }));
};

export const askToRestore = (asked: AskedMail | null): void => {
  useRecoveredStore.setState({ asked });
};

export const forgetRecovered = (id: string): void => {
  useRecoveredStore.setState(({ copies }) => ({
    copies: copies?.filter((copy) => copy.id !== id) ?? null,
  }));
};

export const settleRecovered = async (stored: RecoveryCopies, id: string): Promise<void> => {
  forgetRecovered(id);
  await stored.remove(id).catch(() => undefined);
};

export const dropAccountCopies = async (
  stored: RecoveryCopies,
  accountId: AccountId,
): Promise<void> => {
  const copies = await stored.list().catch(() => []);
  await Promise.all(
    copies
      .filter(({ content }) => content.accountId === accountId)
      .map(({ id }) => settleRecovered(stored, id)),
  );
};
