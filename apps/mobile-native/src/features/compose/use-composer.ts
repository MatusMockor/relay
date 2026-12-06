import type { RecipientEntry } from '@relay/client';
import { type ComposerSession, hasSameRecipients, problemOf, senderIn } from '@relay/client/mobile';
import { useAccounts } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import type { AccountId, DraftContent, MailAccount } from '@relay/shared';
import { useState } from 'react';
import { useComposerSession } from './composer-sessions';
import { useComposerEdit } from './edit-composer';
import { type FieldIssue, outgoingProblemOf } from './outgoing-problem';
import { MAYBE_SENT } from './send-texts';

export interface Composer {
  readonly session: ComposerSession;
  readonly accounts: readonly MailAccount[];
  readonly sender: MailAccount | null;
  readonly problem: FieldIssue | null;
  readonly notice: string | null;
  readonly warning: string | null;
  readonly changeSender: (accountId: AccountId) => void;
  readonly changeRecipients: (entries: readonly RecipientEntry[], text: string) => void;
  readonly changeSubject: (subject: string) => void;
  readonly changeBody: (body: string) => void;
  readonly submit: () => void;
  readonly cancel: () => void;
}

const NO_ACCOUNTS: readonly MailAccount[] = [];

export const useComposer = (
  sessionId: string,
  onSubmit: (sessionId: string) => void,
): Composer | null => {
  const navigation = useNavigation();
  const accounts = useAccounts().data ?? NO_ACCOUNTS;
  const composer = useComposerSession(sessionId);
  const update = useComposerEdit();
  const [problem, setProblem] = useState<FieldIssue | null>(null);
  if (composer === null) {
    return null;
  }
  const { session, notice, warn } = composer;
  const sender = senderIn(accounts, session.content.accountId);

  const change = (changes: Partial<DraftContent>): void => {
    update(sessionId, { ...session, content: { ...session.content, ...changes } });
  };
  const clearProblem = (field: FieldIssue['field']): void => {
    setProblem((current) => (current?.field === field ? null : current));
  };

  return {
    session,
    accounts,
    sender,
    problem,
    notice,
    warning: warn ? MAYBE_SENT : null,
    changeSender: (accountId) => {
      change({ accountId });
    },
    changeRecipients: (entries, text) => {
      const to = entries.map(({ address }) => address);
      const next = { ...session, content: { ...session.content, to }, recipientText: text };
      update(sessionId, next);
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
      clearProblem('body');
    },
    submit: () => {
      if (sender === null) {
        return;
      }
      const found = problemOf(session) ?? outgoingProblemOf(session);
      setProblem(found);
      if (found !== null) {
        return;
      }
      update(sessionId, { ...session, content: { ...session.content, accountId: sender.id } });
      onSubmit(sessionId);
    },
    cancel: () => {
      navigation.goBack();
    },
  };
};
