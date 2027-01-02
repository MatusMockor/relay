import { type AgentRun, type AgentRunState, NO_RUN_FACTS } from '@relay/shared/domain';
import { isWithinWindow } from '../core/shown-window';
import { nameOf, titleOf } from '../core/text';
import { toIso } from '../core/timestamp';
import { reasonOf } from './paperclip-reasons';
import { issueIdOfCard, paperclipWorkOf } from './paperclip-work-ref';
import { LIVE_STATUSES } from './paperclip-schemas';
import type {
  PaperclipCard,
  PaperclipCompany,
  PaperclipFinishedRun,
  PaperclipIssue,
  PaperclipLiveRun,
} from './paperclip-schemas';

export interface PaperclipActivity {
  readonly company: PaperclipCompany;
  readonly cards: readonly PaperclipCard[];
  readonly live: readonly PaperclipLiveRun[];
  readonly finished: readonly PaperclipFinishedRun[];
  readonly issues: readonly PaperclipIssue[];
  readonly agentNames: ReadonlyMap<string, string>;
}

export interface PaperclipRunContext {
  readonly webUrl: string | null;
  readonly now: Date;
}

type Outcome = Pick<AgentRun, 'state' | 'detail'>;

const WAITING_PHASES = new Set(['waiting_for_answer', 'waiting_for_access']);
const CLOSED_ISSUES = new Set(['done', 'cancelled']);
const FAILURE_CARDS = new Set(['failed_run', 'agent_error_alert', 'recovery_action']);

const FINISHED: Readonly<Record<string, { state: AgentRunState; note: string | null }>> = {
  succeeded: { state: 'done', note: null },
  cancelled: { state: 'done', note: 'Zrušené' },
  interrupted: { state: 'done', note: 'Prerušené' },
  failed: { state: 'failed', note: null },
  timed_out: { state: 'failed', note: 'Vypršal čas' },
  scheduled_retry: { state: 'working', note: 'Čaká na ďalší pokus' },
};

export const finishedStateOf = (status: string): AgentRunState | null =>
  FINISHED[status]?.state ?? null;

const describe = (...parts: readonly (string | null | undefined)[]): string | null => {
  const present = parts.filter((part) => part !== null && part !== undefined && part !== '');
  return present.length === 0 ? null : present.join(' - ');
};

const webLink = (path: string | null | undefined, webUrl: string | null): string | null => {
  if (webUrl === null || path === null || path === undefined || !path.startsWith('/')) {
    return null;
  }
  if (!URL.canParse(path, webUrl)) {
    return null;
  }
  const url = new URL(path, webUrl);
  return url.origin === new URL(webUrl).origin ? url.toString() : null;
};

const cardState = ({ sourceKind }: PaperclipCard): AgentRunState =>
  FAILURE_CARDS.has(sourceKind) ? 'failed' : 'needsMe';

const liveState = ({ execution }: PaperclipLiveRun): AgentRunState => {
  if (WAITING_PHASES.has(execution?.phase ?? '')) {
    return 'needsMe';
  }
  return execution?.recoveryOwner === 'board' ? 'failed' : 'working';
};

const leadCards = (cards: readonly PaperclipCard[]): PaperclipCard[] => {
  const ids = new Set(cards.map((card) => card.id));
  return cards.filter(({ id, obligationKey, obligationLeadId }) => {
    if (!obligationKey || !obligationLeadId || !ids.has(obligationLeadId)) {
      return true;
    }
    return id === obligationLeadId;
  });
};

const workKey = (run: { readonly agentId: string; readonly issueId?: string | null }): string =>
  `${run.agentId}/${run.issueId ?? ''}`;

export const finishedAt = (run: PaperclipFinishedRun): string =>
  run.finishedAt ?? run.startedAt ?? run.createdAt;

const newestPerWork = (runs: readonly PaperclipFinishedRun[]): PaperclipFinishedRun[] => {
  const newestFirst = [...runs].sort(
    (left, right) =>
      Date.parse(finishedAt(right)) - Date.parse(finishedAt(left)) ||
      Date.parse(right.createdAt) - Date.parse(left.createdAt),
  );
  const seen = new Set<string>();
  return newestFirst.filter((run) => {
    const key = workKey(run);
    const isNewest = !seen.has(key);
    seen.add(key);
    return isNewest;
  });
};

export const toPaperclipRuns = (
  activity: PaperclipActivity,
  context: PaperclipRunContext,
): AgentRun[] => {
  const { company, live, agentNames } = activity;
  const cards = leadCards(activity.cards).filter((card) =>
    isWithinWindow({ state: cardState(card), updatedAt: card.activityAt }, context.now),
  );
  const issueTitles = new Map(activity.issues.map((issue) => [issue.id, issue.title]));
  const closedIssues = new Set(
    activity.issues.filter(({ status }) => CLOSED_ISSUES.has(status ?? '')).map(({ id }) => id),
  );
  const covered = new Set(
    cards.flatMap((card) => [card.subject.id, card.relatedIssue?.id]).filter((id) => Boolean(id)),
  );
  const liveWork = new Set(live.map(workKey));

  const toRun = (
    run: { id: string; agentId: string; issueId?: string | null },
    outcome: Outcome,
    updatedAt: string,
  ): AgentRun => ({
    ...NO_RUN_FACTS,
    source: 'paperclip',
    id: `${company.id}/run/${run.id}`,
    title: titleOf(
      issueTitles.get(run.issueId ?? ''),
      run.issueId ? 'Úloha bez názvu' : 'Beh bez úlohy',
    ),
    name: nameOf(issueTitles.get(run.issueId ?? '')),
    ...outcome,
    project: company.name,
    machine: null,
    url: webLink(
      company.issuePrefix ? `/${company.issuePrefix}/agents/${run.agentId}/runs/${run.id}` : null,
      context.webUrl,
    ),
    updatedAt: toIso(updatedAt),
    work: paperclipWorkOf(company.id, run.issueId),
  });

  const reported = cards.map(
    (card): AgentRun => ({
      ...NO_RUN_FACTS,
      source: 'paperclip',
      id: `${company.id}/card/${card.id}`,
      title: titleOf(card.subject.title, card.relatedIssue?.title),
      name: nameOf(
        card.relatedIssue?.title,
        card.subject.kind === 'issue' ? card.subject.title : null,
      ),
      state: cardState(card),
      detail: reasonOf(card),
      project: company.name,
      machine: null,
      url: webLink(card.subject.href, context.webUrl),
      updatedAt: toIso(card.activityAt),
      work: paperclipWorkOf(company.id, issueIdOfCard(card)),
    }),
  );

  const running = live
    .map((run) => ({ run, state: liveState(run) }))
    .filter(
      ({ run, state }) =>
        state === 'working' || (!covered.has(run.id) && !covered.has(run.issueId)),
    )
    .map(({ run, state }) =>
      toRun(
        run,
        {
          state,
          detail: describe(
            run.agentName ?? agentNames.get(run.agentId),
            run.status === 'queued' ? 'V poradí' : null,
          ),
        },
        run.lastEventAt ?? run.lastOutputAt ?? run.startedAt ?? run.createdAt,
      ),
    );

  const isShown = (run: PaperclipFinishedRun, state: AgentRunState): boolean => {
    const updatedAt = finishedAt(run);
    if (state !== 'failed') {
      return isWithinWindow({ state: 'done', updatedAt }, context.now);
    }
    const isResolved = covered.has(run.id) || closedIssues.has(run.issueId ?? '');
    return !isResolved && isWithinWindow({ state, updatedAt }, context.now);
  };

  const finished = newestPerWork(activity.finished)
    .filter((run) => !LIVE_STATUSES.has(run.status) && !liveWork.has(workKey(run)))
    .flatMap((run) => {
      const outcome = FINISHED[run.status];
      if (outcome === undefined || !isShown(run, outcome.state)) {
        return [];
      }
      const detail = describe(agentNames.get(run.agentId), outcome.note);
      return [toRun(run, { state: outcome.state, detail }, finishedAt(run))];
    });

  return [...reported, ...running, ...finished];
};
