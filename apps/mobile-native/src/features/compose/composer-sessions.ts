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

export type ComposerPhase = 'editing' | 'preparing' | 'discarded';

export interface OpenComposer {
  readonly session: ComposerSession;
  readonly phase: ComposerPhase;
  readonly confirmingDiscard: boolean;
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
  readonly setBasis: (id: string, basis: ReopenBasis) => void;
  readonly startPreparing: (id: string) => boolean;
  readonly stopPreparing: (id: string) => void;
  readonly askDiscard: (id: string) => void;
  readonly keepWriting: (id: string) => void;
  readonly discard: (id: string) => void;
  readonly close: (id: string) => void;
}

const INITIAL: ComposerSessionsValues = { sessions: {}, opened: 0 };

const FRESH = {
  phase: 'editing',
  confirmingDiscard: false,
  notice: null,
  journalId: null,
  basis: null,
  warn: false,
} as const;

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
  const change = (
    id: string,
    allowed: (composer: OpenComposer) => boolean,
    changes: Partial<OpenComposer>,
  ): boolean => {
    const composer = get().sessions[id];
    if (composer === undefined || !allowed(composer)) {
      return false;
    }
    set(({ sessions }) => ({ sessions: { ...sessions, [id]: { ...composer, ...changes } } }));
    return true;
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
    reopen: (mail, state) =>
      add({
        session: mail.session,
        thread: mail.thread,
        phase: 'editing',
        confirmingDiscard: false,
        ...state,
      }),
    update: (id, session) => {
      change(id, () => true, { session });
    },
    setBasis: (id, basis) => {
      change(id, () => true, { basis });
    },
    setNotice: (id, notice) => {
      change(id, () => true, { notice });
    },
    startPreparing: (id) => change(id, ({ phase }) => phase === 'editing', { phase: 'preparing' }),
    stopPreparing: (id) => {
      change(id, ({ phase }) => phase === 'preparing', { phase: 'editing' });
    },
    askDiscard: (id) => {
      change(id, () => true, { confirmingDiscard: true });
    },
    keepWriting: (id) => {
      change(id, () => true, { confirmingDiscard: false });
    },
    discard: (id) => {
      change(id, () => true, { phase: 'discarded', confirmingDiscard: false });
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

export const resetComposerSessions = (): void => {
  useComposerSessions.setState(INITIAL);
};
