import { type AgentRun, NO_RUN_FACTS } from '@relay/shared/domain';
import { isWithinWindow } from '../core/shown-window';
import { eventListOf, runEventOf } from '../core/run-event';
import { titleOf } from '../core/text';
import { toIso } from '../core/timestamp';
import type { HermesConversation } from './hermes-conversations';
import { type HermesAsked, UNKNOWN_ASK } from './hermes-needs';
import { hermesUrl } from './hermes-url';
import { type TurnEnding, UNVERIFIED } from './turn-ending';
import { ownPreview } from './work/own-message';

const WORKING = new Set(['working', 'starting', 'streaming', 'resuming']);

export interface HermesRunContext {
  readonly profile: string;
  readonly profileName: string;
  readonly baseUrl: string;
  readonly now: Date;
  readonly needs: ReadonlyMap<string, HermesAsked>;
  readonly endings: ReadonlyMap<string, TurnEnding>;
}

type Outcome = Pick<AgentRun, 'state' | 'detail'> &
  Partial<Pick<AgentRun, 'need' | 'events' | 'ending'>>;

const outcomeOf = (
  { session, status }: HermesConversation,
  { needs, endings }: HermesRunContext,
): Outcome => {
  if (status === 'waiting') {
    return {
      state: 'needsMe',
      detail: 'Čaká na odpoveď alebo schválenie',
      ...(needs.get(session.id) ?? UNKNOWN_ASK),
    };
  }
  if (status !== 'idle') {
    return { state: 'working', detail: WORKING.has(status) ? null : `Neznámy stav: ${status}` };
  }
  const ending = endings.get(session.id) ?? UNVERIFIED;
  return ending.state === 'failed'
    ? { state: 'failed', detail: ending.reason, events: eventListOf(runEventOf('turn', ending.at)) }
    : { state: 'done', detail: null, ending: ending.ending };
};

const toRun = (
  { session, activity }: HermesConversation,
  outcome: Outcome,
  context: HermesRunContext,
): AgentRun => {
  const url = hermesUrl(context.baseUrl, '/');
  url.hash = `/${encodeURIComponent(session.id)}?${new URLSearchParams({ profile: context.profile }).toString()}`;
  return {
    ...NO_RUN_FACTS,
    source: 'hermes',
    id: `${context.profile}/${session.id}`,
    title: titleOf(session.title, ownPreview(session.preview)),
    ...outcome,
    project: context.profileName,
    machine: null,
    url: url.toString(),
    updatedAt: toIso(activity * 1000),
    work: { source: 'hermes', profile: context.profile, sessionId: session.id },
  };
};

export const toHermesRuns = (
  conversations: readonly HermesConversation[],
  context: HermesRunContext,
): AgentRun[] =>
  conversations
    .map((conversation) => toRun(conversation, outcomeOf(conversation, context), context))
    .filter((run) => isWithinWindow(run, context.now));
