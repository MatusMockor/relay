import { type AgentRun, type AgentRunState, NO_RUN_FACTS } from '@relay/shared/domain';
import { isWithinWindow } from '../core/shown-window';
import { nameOf, titleOf } from '../core/text';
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

const FINISHED: Readonly<Record<string, { state: AgentRunState; detail: string | null }>> = {
  completed: { state: 'done', detail: null },
  failed: { state: 'failed', detail: null },
  interrupted: { state: 'done', detail: 'Prerušené' },
  cancelled: { state: 'done', detail: 'Zrušené' },
  rolled_back: { state: 'done', detail: 'Vrátené späť' },
};

export interface T3RunContext {
  readonly environmentId: string;
  readonly machine: string | null;
  readonly webUrl: string;
  readonly projects: ReadonlyMap<string, string>;
  readonly now: Date;
}

const stateOf = (thread: T3Thread) => {
  if (thread.waitingForInput === true) {
    return { state: 'needsMe' as const, detail: 'Čaká na odpoveď alebo schválenie' };
  }
  if (T3_ACTIVE_STATUSES.includes(thread.status)) {
    return { state: 'working' as const, detail: null };
  }
  return FINISHED[thread.status] ?? null;
};

export const toT3Run = (thread: T3Thread, context: T3RunContext): AgentRun | null => {
  const outcome = stateOf(thread);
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
    name: nameOf(thread.title),
    ...outcome,
    project: context.projects.get(thread.projectId ?? '') ?? null,
    machine: context.machine,
    url: `${withoutTrailingSlash(context.webUrl)}/threads/${path}`,
    updatedAt: toIso(updatedAt),
    work: null,
  };
};
