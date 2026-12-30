import { ProviderError } from '../../../errors';
import { CHAT_STOPPED_MESSAGE } from './chat-failures';

export const untilAborted = <Result>(
  work: Promise<Result>,
  signal: AbortSignal | undefined,
): Promise<Result> => {
  if (signal === undefined) {
    return work;
  }
  return new Promise((resolve, reject) => {
    const abandon = () => {
      reject(new ProviderError(CHAT_STOPPED_MESSAGE));
    };
    signal.addEventListener('abort', abandon, { once: true });
    work
      .finally(() => {
        signal.removeEventListener('abort', abandon);
      })
      .then(resolve, reject);
    if (signal.aborted) {
      abandon();
    }
  });
};
