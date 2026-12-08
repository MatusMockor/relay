import {
  type ComposerProblem,
  type ComposerSession,
  hasSameRecipients,
  isChanged,
  problemOf,
  senderIn,
} from '@relay/client/mobile';
import { useAccounts } from '@relay/client/react';
import type { AccountId, Address, MailAccount } from '@relay/shared';
import { useState } from 'react';
import { useMobileUi } from '../state/mobile-ui-store';
import { useSendMail } from './use-send-mail';

export interface Composer {
  readonly session: ComposerSession;
  readonly accounts: readonly MailAccount[];
  readonly sender: MailAccount | null;
  readonly problem: ComposerProblem | null;
  readonly discarding: boolean;
  readonly changeSender: (accountId: AccountId) => void;
  readonly changeRecipients: (to: readonly Address[], recipientText: string) => void;
  readonly changeSubject: (subject: string) => void;
  readonly changeBody: (body: string) => void;
  readonly submit: () => void;
  readonly close: () => void;
  readonly keepWriting: () => void;
}

const NO_ACCOUNTS: readonly MailAccount[] = [];

export const useComposer = (opened: ComposerSession): Composer => {
  const accounts = useAccounts().data ?? NO_ACCOUNTS;
  const closeComposer = useMobileUi((state) => state.closeComposer);
  const sendMail = useSendMail();
  const [session, setSession] = useState(opened);
  const [problem, setProblem] = useState<ComposerProblem | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const { content } = session;
  const sender = senderIn(accounts, content.accountId);

  const change = (changes: Partial<ComposerSession['content']>): void => {
    setSession({ ...session, content: { ...content, ...changes } });
  };
  const clearProblem = (field: ComposerProblem['field']): void => {
    setProblem((current) => (current?.field === field ? null : current));
  };

  return {
    session,
    accounts,
    sender,
    problem,
    discarding,
    changeSender: (accountId) => {
      change({ accountId });
    },
    changeRecipients: (to, recipientText) => {
      const next = { ...session, content: { ...content, to: [...to] }, recipientText };
      setSession(next);
      if (hasSameRecipients(session, next)) {
        return;
      }
      clearProblem('recipients');
    },
    changeSubject: (subject) => {
      change({ subject });
      clearProblem('subject');
    },
    changeBody: (body) => {
      change({ body });
    },
    submit: () => {
      if (sender === null) {
        return;
      }
      const found = problemOf(session);
      setProblem(found);
      if (found !== null) {
        return;
      }
      sendMail({ ...session, content: { ...content, accountId: sender.id } });
    },
    close: () => {
      if (isChanged(session)) {
        setDiscarding(true);
        return;
      }
      closeComposer();
    },
    keepWriting: () => {
      setDiscarding(false);
    },
  };
};
