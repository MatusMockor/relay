import type { ThreadDetail } from '@relay/shared/domain';

export const stripThreadBodies = (detail: ThreadDetail): ThreadDetail => ({
  ...detail,
  messages: detail.messages.map((message) => ({
    ...message,
    textBody: null,
    htmlBody: null,
  })),
});
