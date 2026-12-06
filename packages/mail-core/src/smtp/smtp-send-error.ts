import { DeliveryUncertainError, isEngineError, ProviderError } from '@relay/engine';
import { z } from 'zod';

const ServerRejectionSchema = z.object({ responseCode: z.number().int().min(400).max(599) });

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const toSendError = (operation: string, error: unknown): Error => {
  if (isEngineError(error)) {
    return error;
  }
  return new ProviderError(`SMTP ${operation} failed: ${messageOf(error)}`, { cause: error });
};

export const toDeliveryError = (error: unknown, dataSent: boolean): Error => {
  if (!dataSent || isEngineError(error) || ServerRejectionSchema.safeParse(error).success) {
    return toSendError('send', error);
  }
  return new DeliveryUncertainError(`SMTP send failed: ${messageOf(error)}`, { cause: error });
};
