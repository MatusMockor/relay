import { describeError, isChatDeliveryUncertain } from '@relay/client';
import type { AgentWorkWrite } from '@relay/shared';

export type WriteOutcome =
  | { readonly kind: 'done' }
  | { readonly kind: 'uncertain'; readonly message: string | null }
  | { readonly kind: 'failed'; readonly message: string };

export const outcomeOf = async (
  write: () => Promise<AgentWorkWrite<null>>,
): Promise<WriteOutcome> => {
  try {
    const result = await write();
    return result.status === 'done'
      ? { kind: 'done' }
      : { kind: 'uncertain', message: result.message };
  } catch (error) {
    return isChatDeliveryUncertain(error)
      ? { kind: 'uncertain', message: null }
      : { kind: 'failed', message: describeError(error) };
  }
};

export type Uncertain = Extract<WriteOutcome, { readonly kind: 'uncertain' }>;
export type RepeatOutcome = Exclude<WriteOutcome, { readonly kind: 'failed' }>;

export const stillUncertain = (reason: string): Uncertain => ({
  kind: 'uncertain',
  message: `Opakovanie neprešlo: ${reason} O prvom pokuse stále nevedno, či dorazil.`,
});

export const outcomeOfRepeat = async (
  write: () => Promise<AgentWorkWrite<null>>,
): Promise<RepeatOutcome> => {
  const outcome = await outcomeOf(write);
  return outcome.kind === 'failed' ? stillUncertain(outcome.message) : outcome;
};
