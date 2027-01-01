import { describeError, isChatDeliveryUncertain } from '@relay/client';

export const actFailureText = (title: string, error: unknown): string =>
  isChatDeliveryUncertain(error)
    ? `Nevedno, či sa to podarilo. ${describeError(error)}`
    : `${title}: ${describeError(error)}`;
