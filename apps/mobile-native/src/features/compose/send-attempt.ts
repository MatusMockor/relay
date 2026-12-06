import type { MailClient } from '@relay/client';
import { mailSubjectOf, type OutgoingMail } from '@relay/client/mobile';
import type { RepliedThread } from '@relay/client/react';
import type { QueryClient } from '@tanstack/react-query';
import type { AppServices } from '../../app/app-services';
import type { JournaledSend, NewJournaledSend, ResendAttempt } from './journaled-send';

export interface SendContext {
  readonly client: MailClient;
  readonly queryClient: QueryClient;
  readonly services: AppServices;
}

export interface SendAttempt {
  readonly id: string;
  readonly mail: OutgoingMail;
  readonly subject: string;
  readonly messageIdHeader: string;
  readonly replied: RepliedThread | null;
  readonly warn: boolean;
}

export const repliedSnapshotOf = (replied: RepliedThread | null): JournaledSend['replied'] =>
  replied === null ? null : { threadId: replied.id, remindAt: replied.remindAt, actedAfter: false };

export const resendOf = (attempt: SendAttempt): ResendAttempt => ({
  draft: attempt.mail.session.content,
  recipientText: attempt.mail.session.recipientText,
  subject: attempt.subject,
  messageIdHeader: attempt.messageIdHeader,
  replied: repliedSnapshotOf(attempt.replied),
});

export const firstEntryOf = (attempt: SendAttempt): NewJournaledSend => ({
  ...resendOf(attempt),
  id: attempt.id,
  state: 'pending',
  earlierUncertain: [],
  uncertainSeen: false,
  thread: attempt.mail.thread,
  error: null,
});

export const subjectOfMail = (mail: OutgoingMail): string => mailSubjectOf(mail);
