import { buildReplyDraft } from '@relay/client';
import type { Draft, DraftContent, MailAccount, ThreadDetail } from '@relay/shared';
import type { StoredReply } from '../../state/ui-store';

export interface ReplyParts {
  readonly detail: ThreadDetail;
  readonly text: string;
  readonly account: MailAccount;
  readonly accounts: readonly MailAccount[];
  readonly stored?: StoredReply;
  readonly opened?: Draft;
}

export const storedReplyOf = ({ to, subject, inReplyToMessageId }: DraftContent): StoredReply => ({
  to,
  subject,
  inReplyToMessageId,
});

export const replyContent = ({
  detail,
  text,
  account,
  accounts,
  stored,
  opened,
}: ReplyParts): DraftContent => ({
  ...buildReplyDraft(detail, text, account, accounts),
  ...stored,
  ...(text === opened?.body ? { body: text } : {}),
});
