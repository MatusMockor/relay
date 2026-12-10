import {
  ConflictError,
  ExpungeUnsupportedError,
  ProviderError,
  UidValidityChangedError,
} from '../../errors';
import { errorMessage } from '../shared/mail-provider-sessions';
import { FAILED, UNSUPPORTED, UNVERIFIABLE } from './deletion-copy';

export const deletionFailure = (error: unknown): Error => {
  if (error === null) {
    return new ConflictError(UNVERIFIABLE);
  }
  if (error instanceof ExpungeUnsupportedError) {
    return new ProviderError(UNSUPPORTED, { cause: error });
  }
  if (error instanceof UidValidityChangedError) {
    return new ConflictError(UNVERIFIABLE, { cause: error });
  }
  return new ProviderError(`${FAILED}: ${errorMessage(error)}`, { cause: error });
};
