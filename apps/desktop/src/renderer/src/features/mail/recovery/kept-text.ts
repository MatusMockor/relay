import type { Draft, DraftContent, RecoveryCopy } from '@relay/shared';
import { draftOfCopy } from './draft-of-copy';

const fullText = (content: DraftContent): string => {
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

export const keptDraftOf = (
  { content }: RecoveryCopy,
  drafts: readonly Draft[],
): Draft | undefined => {
  const text = fullText(draftOfCopy(content));
  return drafts.find((draft) => fullText(draft) === text);
};

export const withoutRepeats = (copies: readonly RecoveryCopy[]): readonly RecoveryCopy[] => {
  const texts = copies.map(({ content }) => fullText(draftOfCopy(content)));
  return copies.filter((_copy, index) => texts.indexOf(texts[index] ?? '') === index);
};
