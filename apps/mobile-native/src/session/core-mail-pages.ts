import { MailClientError } from '@relay/client';
import type { CoreConnection } from '@relay/mobile-core';
import type { MailPages } from '../features/thread/mail-pages';

export const coreMailPages = (connection: Pick<CoreConnection, 'request'>): MailPages => ({
  page: async (request) => {
    const result = await connection.request(request);
    if (!result.ok) {
      throw new MailClientError(result.error);
    }
    return result.data;
  },
});
