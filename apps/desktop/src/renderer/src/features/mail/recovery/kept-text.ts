import type { Address, Draft, DraftContent, RecoveryCopy } from '@relay/shared';

const emailsOf = (addresses: readonly Address[]): string =>
  addresses.map(({ email }) => email.toLowerCase()).join();

const plain = (text: string): string => text.replace(/\r\n/g, '\n').trim();

export const isSameText = (left: DraftContent, right: DraftContent): boolean =>
  left.accountId === right.accountId &&
  left.inReplyToThreadId === right.inReplyToThreadId &&
  plain(left.subject) === plain(right.subject) &&
  plain(left.body) === plain(right.body) &&
  emailsOf(left.to) === emailsOf(right.to) &&
  emailsOf(left.cc) === emailsOf(right.cc) &&
  emailsOf(left.bcc) === emailsOf(right.bcc);

export const draftOfCopy = (copy: RecoveryCopy, drafts: readonly Draft[]): Draft | undefined =>
  drafts.find(({ id }) => id === copy.draftId);

export const isUntouched = (copy: RecoveryCopy, draft: Draft): boolean =>
  draft.updatedAt === copy.draftUpdatedAt;

const continues = (draft: Draft, { content }: RecoveryCopy): boolean =>
  plain(draft.subject) === plain(content.subject) &&
  plain(draft.body).startsWith(plain(content.body));

export const isKept = (copy: RecoveryCopy, drafts: readonly Draft[]): boolean => {
  if (drafts.some((draft) => isSameText(draft, copy.content))) {
    return true;
  }
  if (copy.draftId === null) {
    return false;
  }
  const draft = draftOfCopy(copy, drafts);
  return draft === undefined || (!isUntouched(copy, draft) && continues(draft, copy));
};

export const withoutRepeats = (copies: readonly RecoveryCopy[]): readonly RecoveryCopy[] =>
  copies.filter(
    (copy, index) => copies.findIndex(({ content }) => isSameText(content, copy.content)) === index,
  );
