import { missingSubject, type RecipientEntry } from '@relay/client';
import { type ComposerSession, hasSameRecipients, problemOf, senderIn } from '@relay/client/mobile';
import { useNavigation } from '@react-navigation/native';
import type { AccountId, DraftContent, MailAccount } from '@relay/shared';
import { useRef, useState } from 'react';
import { useVisibleAccounts } from '../accounts/use-visible-accounts';
import { confirmMissingSubject } from './confirm-missing-subject';
import { useComposerSession, useComposerSessions } from './composer-sessions';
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

export const useComposer = (
  sessionId: string,
  onSubmit: (sessionId: string) => void,
  focusSubject: () => void,
): Composer | null => {
  const navigation = useNavigation();
  const accounts = useVisibleAccounts();
  const composer = useComposerSession(sessionId);
  const update = useComposerEdit();
  const [problem, setProblem] = useState<FieldIssue | null>(null);
  const confirming = useRef(false);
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
  const blocked = (current: ComposerSession): boolean => {
    const found = problemOf(current) ?? outgoingProblemOf(current);
    setProblem(found);
    return found !== null;
  };
  const submitChecked = (current: ComposerSession): void => {
    const from = senderIn(accounts, current.content.accountId);
    if (from === null || blocked(current)) {
      return;
    }
    update(sessionId, { ...current, content: { ...current.content, accountId: from.id } });
    onSubmit(sessionId);
  };
  const sendCurrent = (): void => {
    const current = useComposerSessions.getState().sessions[sessionId]?.session;
    if (current !== undefined) {
      submitChecked(current);
    }
  };
  const settle = (next: () => void) => (): void => {
    confirming.current = false;
    next();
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
    },
    submit: () => {
      if (sender === null || confirming.current) {
        return;
      }
      if (!missingSubject(session.content.subject)) {
        submitChecked(session);
        return;
      }
      if (blocked(session)) {
        return;
      }
      confirming.current = true;
      confirmMissingSubject({
        onBack: settle(focusSubject),
        onSend: settle(sendCurrent),
        onDismiss: settle(() => undefined),
      });
    },
    cancel: () => {
      navigation.goBack();
    },
  };
};
