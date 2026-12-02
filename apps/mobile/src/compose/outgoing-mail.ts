import { type OpenedThread, useMobileUi } from '../state/mobile-ui-store';
import type { ComposerSession } from './composer-session';

export interface OutgoingMail {
  readonly session: ComposerSession;
  readonly thread: OpenedThread | null;
}

export const mailSubjectOf = ({ session }: OutgoingMail): string => {
  const { subject } = session.content;
  return subject.trim() === '' ? '(bez predmetu)' : subject;
};

export const outgoingMailOf = (session: ComposerSession): OutgoingMail => {
  const { opened, tab } = useMobileUi.getState();
  const threadId = session.content.inReplyToThreadId;
  if (threadId === null) {
    return { session, thread: null };
  }
  return { session, thread: opened?.threadId === threadId ? opened : { threadId, origin: tab } };
};

export const closeMail = ({ thread }: OutgoingMail): void => {
  const { opened, closeComposer, closeThread } = useMobileUi.getState();
  closeComposer();
  if (thread === null || opened?.threadId !== thread.threadId) {
    return;
  }
  closeThread();
};

export const reopenMail = ({ session, thread }: OutgoingMail): boolean => {
  const { composer, selectTab, openThread, openComposer } = useMobileUi.getState();
  if (composer !== null) {
    return false;
  }
  if (thread !== null) {
    selectTab(thread.origin);
    openThread(thread.threadId, thread.origin);
  }
  openComposer({ ...session, initial: { ...session.initial } });
  return true;
};
