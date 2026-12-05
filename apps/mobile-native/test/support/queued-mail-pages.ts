import type { MailPageResult } from '@relay/mobile-core';
import type { MailPages } from '../../src/features/thread/mail-pages';

export const queuedMailPages = (results: readonly (MailPageResult | Error)[]): MailPages => {
  const queue = [...results];
  return {
    page: () => {
      const next = queue.length > 1 ? queue.shift() : queue[0];
      if (next === undefined || next instanceof Error) {
        return Promise.reject(next ?? new Error('Žiadna odpoveď'));
      }
      return Promise.resolve(next);
    },
  };
};
