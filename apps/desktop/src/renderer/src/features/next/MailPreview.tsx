import { listTimeLabel } from '@relay/client';
import { useAccounts } from '@relay/client/react';
import { SourceLogo } from '../connect/SourceLogo';
import type { MailItem } from './next-item';
import { accountLabel, senderOf, subjectOf } from './next-labels';
import { PreviewActions } from './PreviewActions';

export interface MailPreviewProps {
  readonly item: MailItem;
  readonly now: Date;
  readonly onOpen: () => void;
}

export function MailPreview({ item, now, onOpen }: MailPreviewProps) {
  const { thread } = item;
  const account = useAccounts().data?.find(({ id }) => id === thread.accountId);
  return (
    <>
      <div className="nx-where">
        <SourceLogo source="mail" size={16} />
        <span>{accountLabel(account)}</span>
      </div>
      <h2>{subjectOf(thread)}</h2>
      <span className="nx-by">
        <b>{senderOf(thread)}</b>
        <time dateTime={thread.lastMessageAt}>{listTimeLabel(thread.lastMessageAt, now)}</time>
      </span>
      <p className="nx-detail">{thread.snippet}</p>
      <PreviewActions
        label="Otvoriť e-mail"
        icon="mail"
        handOver={{ kind: 'mail', threadId: thread.id }}
        onOpen={onOpen}
      />
    </>
  );
}
