import { type AgentWorkRef, agentWorkKeyOf } from '@relay/shared';
import { create } from 'zustand';
import type { OpenedWork } from '../work-context';
import { outcomeOf } from '../write/write-outcome';

export type RetryState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending' }
  | { readonly kind: 'checking' }
  | { readonly kind: 'done' }
  | { readonly kind: 'uncertain'; readonly message: string | null; readonly silent: boolean }
  | { readonly kind: 'failed'; readonly message: string };

interface RetryStore {
  readonly retries: Readonly<Record<string, RetryState>>;
}

export interface RetryOffer {
  readonly sourceKey: string;
  readonly retryKey: string;
}

const IDLE: RetryState = { kind: 'idle' };

const useRetryStore = create<RetryStore>(() => ({ retries: {} }));

const keyOf = (work: AgentWorkRef, retryKey: string): string =>
  JSON.stringify([agentWorkKeyOf(work), retryKey]);

const retryOf = (key: string): RetryState => useRetryStore.getState().retries[key] ?? IDLE;

const setRetry = (key: string, state: RetryState): void => {
  useRetryStore.setState(({ retries }) => ({ retries: { ...retries, [key]: state } }));
};

export const useRetry = (work: AgentWorkRef, retryKey: string): RetryState =>
  useRetryStore(({ retries }) => retries[keyOf(work, retryKey)] ?? IDLE);

export const resetRetries = (): void => {
  useRetryStore.setState({ retries: {} });
};

export const retryRun = async (
  { work, client, watcher }: OpenedWork,
  { sourceKey, retryKey }: RetryOffer,
): Promise<void> => {
  const key = keyOf(work, retryKey);
  const { kind } = retryOf(key);
  if (kind !== 'idle' && kind !== 'failed') {
    return;
  }
  setRetry(key, { kind: 'sending' });
  const outcome = await outcomeOf(() =>
    client.retry({ ref: work, sourceKey, retryKey, requestKey: crypto.randomUUID() }),
  );
  setRetry(key, outcome.kind === 'uncertain' ? { ...outcome, silent: false } : outcome);
  if (outcome.kind === 'done') {
    await watcher.reread();
  }
};

export const checkRetry = async (
  { work, watcher }: OpenedWork,
  { retryKey }: RetryOffer,
): Promise<void> => {
  const key = keyOf(work, retryKey);
  const state = retryOf(key);
  if (state.kind !== 'uncertain') {
    return;
  }
  setRetry(key, { kind: 'checking' });
  const detail = await watcher.reread();
  setRetry(key, detail === null ? { ...state, silent: true } : IDLE);
};
