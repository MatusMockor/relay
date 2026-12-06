import type { ThreadId } from '@relay/shared';
import type { ComposerSession } from './composer-session';

export interface OutgoingMail {
  readonly session: ComposerSession;
  readonly thread: { readonly threadId: ThreadId; readonly origin: string } | null;
}

export const mailSubjectOf = ({ session }: OutgoingMail): string => {
  const { subject } = session.content;
  return subject.trim() === '' ? '(bez predmetu)' : subject;
};
