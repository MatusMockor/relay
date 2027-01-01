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
