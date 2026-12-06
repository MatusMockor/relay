import type { RecipientEntry } from '@relay/client';
import {
  type ComposerProblem,
  type ComposerSession,
  hasSameRecipients,
  problemOf,
  senderIn,
} from '@relay/client/mobile';
import { useAccounts } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import type { AccountId, DraftContent, MailAccount } from '@relay/shared';
import { useState } from 'react';
import { useAppServices } from '../../app/app-services';
import { useComposerSession, useComposerSessions } from './composer-sessions';
import { draftEditOf } from './journal-mail';
import { MAYBE_SENT } from './send-texts';

export interface Composer {
  readonly session: ComposerSession;
  readonly accounts: readonly MailAccount[];
  readonly sender: MailAccount | null;
  readonly problem: ComposerProblem | null;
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
  const updateSession = useComposerSessions((state) => state.update);
  const { drafts } = useAppServices().sends;
  const [problem, setProblem] = useState<ComposerProblem | null>(null);
  if (composer === null) {
    return null;
  }
  const { session, notice, journalId, warn } = composer;
  const sender = senderIn(accounts, session.content.accountId);

  const update = (id: string, next: ComposerSession): void => {
    updateSession(id, next);
    if (journalId === null) {
      return;
    }
    drafts.save(journalId, draftEditOf(next));
  };

  const change = (changes: Partial<DraftContent>): void => {
    update(sessionId, { ...session, content: { ...session.content, ...changes } });
  };
  const clearProblem = (field: ComposerProblem['field']): void => {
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
    },
    changeBody: (body) => {
      change({ body });
      clearProblem('body');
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
      update(sessionId, { ...session, content: { ...session.content, accountId: sender.id } });
      onSubmit(sessionId);
    },
    cancel: () => {
      navigation.goBack();
    },
  };
};
