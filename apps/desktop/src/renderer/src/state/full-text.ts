import type { DraftContent } from '@relay/shared';

export const fullTextOf = (content: DraftContent): string => {
  const addresses = [content.to, content.cc, content.bcc].map((list) =>
    list.map(({ name, email }) => [name, email]),
  );
  return JSON.stringify([
    content.accountId,
    addresses,
    content.subject,
    content.body,
    content.inReplyToThreadId,
    content.inReplyToMessageId,
  ]);
};

export const persistedTextOf = (content: DraftContent): string =>
  fullTextOf({
    ...content,
    subject: content.subject.trim(),
    body: content.body.replace(/\r\n?/g, '\n'),
  });
