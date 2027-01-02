import type { FinishedConversation } from './hermes-endings';
import type { HermesActiveSession, HermesListedSession } from './hermes-schemas';

export interface HermesConversation {
  readonly session: HermesActiveSession | HermesListedSession;
  readonly status: string;
  readonly activity: number;
}

const isEmpty = ({ session, status }: HermesConversation): boolean =>
  status === 'idle' && session.message_count === 0;

export const conversationsOf = (
  active: readonly HermesActiveSession[],
  listed: readonly HermesListedSession[],
): HermesConversation[] => {
  const byId = new Map(listed.map((session) => [session.id, session]));
  const activeIds = new Set(active.map((session) => session.id));
  const conversations = [
    ...active.map((session) => ({
      session: { ...session, preview: session.preview || byId.get(session.id)?.preview },
      status: session.status,
      activity: byId.get(session.id)?.last_active_at ?? session.last_active ?? session.started_at,
    })),
    ...[...byId.values()]
      .filter((session) => !activeIds.has(session.id))
      .map((session) => ({
        session,
        status: session.running === true ? 'working' : 'idle',
        activity: session.last_active_at ?? session.started_at,
      })),
  ];
  return conversations.filter((conversation) => !isEmpty(conversation));
};

export const waitingIn = (conversations: readonly HermesConversation[]): string[] =>
  conversations.filter(({ status }) => status === 'waiting').map(({ session }) => session.id);

export const finishedIn = (
  conversations: readonly HermesConversation[],
  since: number,
): FinishedConversation[] =>
  conversations
    .filter(({ status, activity }) => status === 'idle' && activity >= since)
    .map(({ session, activity }) => ({
      sessionId: session.id,
      mark: JSON.stringify([activity, session.message_count]),
      activity,
    }));
