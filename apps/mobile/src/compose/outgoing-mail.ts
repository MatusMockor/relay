import type { ComposerSession, OutgoingMail } from '@relay/client/mobile';
import { type OpenedThread, useMobileUi } from '../state/mobile-ui-store';

export interface MobileOutgoingMail extends OutgoingMail {
  readonly thread: OpenedThread | null;
  readonly maybeSent: boolean;
}

export const outgoingMailOf = (session: ComposerSession): MobileOutgoingMail => {
  const { opened, tab, composerMaybeSent: maybeSent } = useMobileUi.getState();
  const threadId = session.content.inReplyToThreadId;
  if (threadId === null) {
    return { session, thread: null, maybeSent };
  }
  const thread = opened?.threadId === threadId ? opened : { threadId, origin: tab };
  return { session, thread, maybeSent };
};

export const closeMail = ({ thread }: MobileOutgoingMail): void => {
  const { opened, closeComposer, closeThread } = useMobileUi.getState();
  closeComposer();
  if (thread === null || opened?.threadId !== thread.threadId) {
    return;
  }
  closeThread();
};

export const reopenMail = ({ session, thread, maybeSent }: MobileOutgoingMail): boolean => {
  const { composer, selectTab, openThread, openComposer } = useMobileUi.getState();
  if (composer !== null) {
    return false;
  }
  if (thread !== null) {
    selectTab(thread.origin);
    openThread(thread.threadId, thread.origin);
  }
  openComposer({ ...session, initial: { ...session.initial } }, maybeSent);
  return true;
};
