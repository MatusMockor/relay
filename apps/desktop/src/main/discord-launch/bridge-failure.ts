import { ConfigurationError } from '@relay/discord-bridge';
import { ConflictError } from '@relay/engine';

export const withReadableFailure = async <Value>(work: () => Promise<Value>): Promise<Value> => {
  try {
    return await work();
  } catch (error) {
    if (error instanceof ConfigurationError) {
      throw new ConflictError(error.message, { cause: error });
    }
    throw error;
  }
};
