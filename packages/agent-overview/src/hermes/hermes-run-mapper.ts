import { type AgentRun, NO_RUN_FACTS } from '@relay/shared/domain';
import { isWithinWindow } from '../core/shown-window';
import { nameOf, titleOf } from '../core/text';
import { toIso } from '../core/timestamp';
import { hermesUrl } from './hermes-url';
import type { HermesActiveSession, HermesListedSession } from './hermes-schemas';
import { ownPreview } from './work/own-message';

const WORKING = new Set(['working', 'starting', 'streaming', 'resuming']);

export interface HermesProfileContext {
  readonly profile: string;
  readonly profileName: string;
  readonly baseUrl: string;
  readonly now: Date;
}

type Outcome = Pick<AgentRun, 'state' | 'detail'>;

const outcomeOf = (status: string): Outcome => {
  if (status === 'waiting') {
    return { state: 'needsMe', detail: 'Čaká na odpoveď alebo schválenie' };
  }
  if (status === 'idle') {
    return { state: 'done', detail: null };
  }
  return { state: 'working', detail: WORKING.has(status) ? null : `Neznámy stav: ${status}` };
};

const isWorthShowing = (
  outcome: Outcome,
  updatedAt: string,
  messageCount: number | null | undefined,
  now: Date,
): boolean =>
  isWithinWindow({ state: outcome.state, updatedAt }, now) &&
  (outcome.state !== 'done' || messageCount !== 0);

const toRun = (
  session: HermesActiveSession | HermesListedSession,
  outcome: Outcome,
  updatedAt: string,
  context: HermesProfileContext,
): AgentRun => {
  const url = hermesUrl(context.baseUrl, '/');
  url.hash = `/${encodeURIComponent(session.id)}?${new URLSearchParams({ profile: context.profile }).toString()}`;
  return {
    ...NO_RUN_FACTS,
    source: 'hermes',
    id: `${context.profile}/${session.id}`,
    title: titleOf(session.title, ownPreview(session.preview)),
    name: nameOf(session.title),
    ...outcome,
    project: context.profileName,
    machine: null,
    url: url.toString(),
    updatedAt,
    work: { source: 'hermes', profile: context.profile, sessionId: session.id },
  };
};

export const toHermesRuns = (
  active: readonly HermesActiveSession[],
  listed: readonly HermesListedSession[],
  context: HermesProfileContext,
): AgentRun[] => {
  const byId = new Map(listed.map((session) => [session.id, session]));
  const activeIds = new Set(active.map((session) => session.id));
  const candidates = [
    ...active.map((session) => ({
      session,
      outcome: outcomeOf(session.status),
      activity: byId.get(session.id)?.last_active_at ?? session.last_active ?? session.started_at,
    })),
    ...[...byId.values()]
      .filter((session) => !activeIds.has(session.id))
      .map((session) => ({
        session,
        outcome: outcomeOf(session.running === true ? 'working' : 'idle'),
        activity: session.last_active_at ?? session.started_at,
      })),
  ];
  return candidates
    .map((candidate) => ({ ...candidate, updatedAt: toIso(candidate.activity * 1000) }))
    .filter(({ session, outcome, updatedAt }) =>
      isWorthShowing(outcome, updatedAt, session.message_count, context.now),
    )
    .map(({ session, outcome, updatedAt }) => toRun(session, outcome, updatedAt, context));
};
