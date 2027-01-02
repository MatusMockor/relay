import { type AgentRun, NO_RUN_FACTS } from '@relay/shared/domain';
import { isWithinWindow } from '../core/shown-window';
import { eventListOf, runEventOf } from '../core/run-event';
import { titleOf } from '../core/text';
import { toIso } from '../core/timestamp';
import { encodeSegment, withoutTrailingSlash } from '../core/url-segment';
import type { T3Thread } from './t3-schemas';

export const T3_ACTIVE_STATUSES = ['preparing', 'queued', 'starting', 'running', 'waiting'];
export const T3_FINISHED_STATUSES = [
  'completed',
  'failed',
  'interrupted',
  'cancelled',
  'rolled_back',
];

type Outcome = Pick<AgentRun, 'state' | 'detail'> & Partial<Pick<AgentRun, 'need' | 'ending'>>;

const FINISHED: Readonly<Record<string, Outcome>> = {
  completed: { state: 'done', detail: null, ending: 'finished' },
  failed: { state: 'failed', detail: null },
  interrupted: { state: 'done', detail: 'Prerušené', ending: 'interrupted' },
  cancelled: { state: 'done', detail: 'Zrušené', ending: 'cancelled' },
  rolled_back: { state: 'done', detail: 'Vrátené späť', ending: 'cancelled' },
};

export interface T3RunContext {
  readonly environmentId: string;
  readonly machine: string | null;
  readonly webUrl: string;
  readonly projects: ReadonlyMap<string, string>;
  readonly now: Date;
}

const outcomeOf = (thread: T3Thread): Outcome | null => {
  if (thread.waitingForInput === true) {
    return {
      state: 'needsMe',
      detail: 'Čaká na odpoveď alebo schválenie',
      need: { kind: 'other', text: null, expiresAt: null },
    };
  }
  if (T3_ACTIVE_STATUSES.includes(thread.status)) {
    return { state: 'working', detail: null };
  }
  return FINISHED[thread.status] ?? null;
};

export const toT3Run = (thread: T3Thread, context: T3RunContext): AgentRun | null => {
  const outcome = outcomeOf(thread);
  if (outcome === null) {
    return null;
  }
  const { updatedAt } = thread;
  if (!isWithinWindow({ state: outcome.state, updatedAt }, context.now)) {
    return null;
  }
  const path = [context.environmentId, thread.threadId].map(encodeSegment).join('/');
  return {
    ...NO_RUN_FACTS,
    source: 't3',
    id: `${context.environmentId}/${thread.threadId}`,
    title: titleOf(thread.title),
    events: outcome.state === 'failed' ? eventListOf(runEventOf('run', thread.latestRunId)) : null,
    ...outcome,
    project: context.projects.get(thread.projectId ?? '') ?? null,
    machine: context.machine,
    url: `${withoutTrailingSlash(context.webUrl)}/threads/${path}`,
    updatedAt: toIso(updatedAt),
    work: null,
  };
};
