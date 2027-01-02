import { type AgentWorkRef, agentWorkKeyOf, type AgentWorkSourceKind } from '@relay/shared';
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

export interface RetryOffer {
  readonly sourceKey: string;
  readonly retryKey: string;
}

interface KeptRetry extends RetryOffer {
  readonly source: AgentWorkSourceKind;
  readonly state: RetryState;
}

export const MAX_FINISHED_RETRIES = 8;

interface RetryStore {
  readonly retries: Readonly<Record<string, KeptRetry>>;
}

const IDLE: RetryState = { kind: 'idle' };

const useRetryStore = create<RetryStore>(() => ({ retries: {} }));

const isOf = (kept: KeptRetry, offer: RetryOffer | null): boolean =>
  kept.sourceKey === offer?.sourceKey && kept.retryKey === offer.retryKey;

const stateIn = ({ retries }: RetryStore, work: AgentWorkRef, offer: RetryOffer): RetryState => {
  const kept = retries[agentWorkKeyOf(work)];
  return kept !== undefined && isOf(kept, offer) ? kept.state : IDLE;
};

const retryOf = (work: AgentWorkRef, offer: RetryOffer): RetryState =>
  stateIn(useRetryStore.getState(), work, offer);

const setRetry = (
  work: AgentWorkRef,
  { sourceKey, retryKey }: RetryOffer,
  state: RetryState,
): void => {
  const kept: KeptRetry = { sourceKey, retryKey, source: work.source, state };
  const workKey = agentWorkKeyOf(work);
  useRetryStore.setState(({ retries: { [workKey]: _before, ...others } }) => ({
    retries: withinLimit({ ...others, [workKey]: kept }),
  }));
};

const PENDING: ReadonlySet<RetryState['kind']> = new Set(['sending', 'checking', 'uncertain']);

const isPending = ({ state }: KeptRetry): boolean => PENDING.has(state.kind);

const withinLimit = (retries: RetryStore['retries']): RetryStore['retries'] => {
  const known = Object.entries(retries);
  const finished = known.filter(([, kept]) => !isPending(kept)).map(([workKey]) => workKey);
  const dropped = new Set(finished.slice(0, -MAX_FINISHED_RETRIES));
  return Object.fromEntries(known.filter(([workKey]) => !dropped.has(workKey)));
};

const forget = (isForgotten: (workKey: string, kept: KeptRetry) => boolean): void => {
  const known = Object.entries(useRetryStore.getState().retries);
  const kept = known.filter(([workKey, retry]) => !isForgotten(workKey, retry));
  if (kept.length < known.length) {
    useRetryStore.setState({ retries: Object.fromEntries(kept) });
  }
};

export const useRetry = (work: AgentWorkRef, offer: RetryOffer): RetryState =>
  useRetryStore((store) => stateIn(store, work, offer));

export const retriesKept = (): number => Object.keys(useRetryStore.getState().retries).length;

export const keepRetryOf = (work: AgentWorkRef, offer: RetryOffer | null): void => {
  forget((workKey, kept) => workKey === agentWorkKeyOf(work) && !isOf(kept, offer));
};

export const forgetRetriesOf = (source: AgentWorkSourceKind): void => {
  forget((_workKey, kept) => kept.source === source);
};

export const resetRetries = (): void => {
  useRetryStore.setState({ retries: {} });
};

export const retryRun = async (
  { work, client, watcher }: OpenedWork,
  offer: RetryOffer,
): Promise<void> => {
  const { kind } = retryOf(work, offer);
  if (kind !== 'idle' && kind !== 'failed') {
    return;
  }
  const sending: RetryState = { kind: 'sending' };
  setRetry(work, offer, sending);
  const { sourceKey, retryKey } = offer;
  const outcome = await outcomeOf(() =>
    client.retry({ ref: work, sourceKey, retryKey, requestKey: crypto.randomUUID() }),
  );
  if (retryOf(work, offer) !== sending) {
    return;
  }
  setRetry(work, offer, outcome.kind === 'uncertain' ? { ...outcome, silent: false } : outcome);
  if (outcome.kind === 'done') {
    await watcher.reread();
  }
};

export const checkRetry = async (
  { work, watcher }: OpenedWork,
  offer: RetryOffer,
): Promise<void> => {
  const state = retryOf(work, offer);
  if (state.kind !== 'uncertain') {
    return;
  }
  const checking: RetryState = { kind: 'checking' };
  setRetry(work, offer, checking);
  const detail = await watcher.reread();
  if (retryOf(work, offer) === checking) {
    setRetry(work, offer, detail === null ? { ...state, silent: true } : IDLE);
  }
};
