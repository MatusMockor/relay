import {
  type ComposerSession,
  isChanged,
  newMailSession,
  type OutgoingMail,
  replySession,
} from '@relay/client/mobile';
import type { MailAccount, ThreadDetail } from '@relay/shared';
import { create } from 'zustand';
import { DEFAULT_THREAD_ORIGIN, type ThreadOrigin } from '../../navigation/routes';
import type { ReopenBasis } from './journaled-send';

export interface OpenComposer {
  readonly session: ComposerSession;
  readonly thread: OutgoingMail['thread'];
  readonly notice: string | null;
  readonly journalId: string | null;
  readonly basis: ReopenBasis | null;
  readonly warn: boolean;
}

export interface ReopenedState {
  readonly notice: string | null;
  readonly journalId: string;
  readonly basis: ReopenBasis;
  readonly warn: boolean;
}

interface ComposerSessionsValues {
  readonly sessions: Readonly<Record<string, OpenComposer>>;
  readonly opened: number;
}

export interface ComposerSessionsState extends ComposerSessionsValues {
  readonly openNewMail: (account: MailAccount) => string;
  readonly openReply: (
    detail: ThreadDetail,
    accounts: readonly MailAccount[],
    origin?: ThreadOrigin,
  ) => string;
  readonly reopen: (mail: OutgoingMail, state: ReopenedState) => string;
  readonly update: (id: string, session: ComposerSession) => void;
  readonly setNotice: (id: string, notice: string | null) => void;
  readonly close: (id: string) => void;
}

const INITIAL: ComposerSessionsValues = { sessions: {}, opened: 0 };

const FRESH = { notice: null, journalId: null, basis: null, warn: false } as const;

const withoutSession = (
  sessions: Readonly<Record<string, OpenComposer>>,
  id: string,
): Readonly<Record<string, OpenComposer>> =>
  Object.fromEntries(Object.entries(sessions).filter(([key]) => key !== id));

export const useComposerSessions = create<ComposerSessionsState>((set, get) => {
  const add = (composer: OpenComposer): string => {
    const opened = get().opened + 1;
    const id = `composer-${opened}`;
    set(({ sessions }) => ({ sessions: { ...sessions, [id]: composer }, opened }));
    return id;
  };
  return {
    ...INITIAL,
    openNewMail: (account) => add({ session: newMailSession(account), thread: null, ...FRESH }),
    openReply: (detail, accounts, origin = DEFAULT_THREAD_ORIGIN) =>
      add({
        session: replySession(detail, accounts),
        thread: { threadId: detail.thread.id, origin },
        ...FRESH,
      }),
    reopen: (mail, state) => add({ session: mail.session, thread: mail.thread, ...state }),
    update: (id, session) => {
      const composer = get().sessions[id];
      if (composer === undefined) {
        return;
      }
      set(({ sessions }) => ({ sessions: { ...sessions, [id]: { ...composer, session } } }));
    },
    setNotice: (id, notice) => {
      const composer = get().sessions[id];
      if (composer === undefined) {
        return;
      }
      set(({ sessions }) => ({ sessions: { ...sessions, [id]: { ...composer, notice } } }));
    },
    close: (id) => {
      set(({ sessions }) => ({ sessions: withoutSession(sessions, id) }));
    },
  };
});

export const useComposerSession = (id: string): OpenComposer | null =>
  useComposerSessions((state) => state.sessions[id] ?? null);

export const isComposerChanged = ({ session, journalId }: OpenComposer): boolean =>
  journalId !== null || isChanged(session);

export const openJournalIds = ({ sessions }: ComposerSessionsValues): readonly string[] =>
  Object.values(sessions).flatMap(({ journalId }) => (journalId === null ? [] : [journalId]));

export const sessionIdOfJournal = (journalId: string): string | null =>
  Object.entries(useComposerSessions.getState().sessions).find(
    ([, composer]) => composer.journalId === journalId,
  )?.[0] ?? null;

const claimedSends = new Set<string>();

export const claimSend = (id: string): boolean => {
  if (claimedSends.has(id)) {
    return false;
  }
  claimedSends.add(id);
  return true;
};

export const releaseSend = (id: string): void => {
  claimedSends.delete(id);
};

export const resetComposerSessions = (): void => {
  claimedSends.clear();
  useComposerSessions.setState(INITIAL);
};
