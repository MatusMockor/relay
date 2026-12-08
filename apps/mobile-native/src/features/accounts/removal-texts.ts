import { MailClientError } from '@relay/client';

export const THREAD_REMOVED = 'Konverzácia už v telefóne nie je.';

export const removedThreadError = (): MailClientError =>
  new MailClientError({ code: 'not_found', message: THREAD_REMOVED });

export const isRemovedThreadError = (error: unknown): boolean =>
  error instanceof MailClientError &&
  error.code === 'not_found' &&
  error.message === THREAD_REMOVED;
