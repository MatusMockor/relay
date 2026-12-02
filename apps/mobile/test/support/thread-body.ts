import type { MailClient } from '@relay/client';
import type { Message, ThreadDetail } from '@relay/shared';

export const withBody =
  (change: (message: Message) => Partial<Message>) =>
  (client: MailClient): MailClient => ({
    ...client,
    getThread: async (id): Promise<ThreadDetail> => {
      const detail = await client.getThread(id);
      return {
        ...detail,
        messages: detail.messages.map((message) => ({ ...message, ...change(message) })),
      };
    },
  });
