import { type AgentRun, NO_RUN_FACTS } from '@relay/shared/domain';
import { isWithinWindow } from '../core/shown-window';
import { runEventOf } from '../core/run-event';
import { titleOf } from '../core/text';
import { toIso } from '../core/timestamp';
import type { PaperclipActivity, PaperclipRunContext } from './paperclip-activity';
import { codeOf } from './paperclip-code';
import { shownCards, toCardRun } from './paperclip-card-run';
import { endingOf, finishedStateOf, isClosedIssue } from './paperclip-endings';
import { liveFactsOf } from './paperclip-live-facts';
import { LIVE_STATUSES, type PaperclipFinishedRun } from './paperclip-schemas';
import { webLink } from './paperclip-web-link';
import { paperclipWorkOf } from './paperclip-work-ref';

type Outcome = Pick<AgentRun, 'state' | 'detail'> & Partial<AgentRun>;

const NOTES: Readonly<Record<string, string>> = {
  timed_out: 'Vypršal čas',
  scheduled_retry: 'Čaká na ďalší pokus',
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

const noteOf = (run: PaperclipFinishedRun): string | null =>
  NOTES[run.status] ?? (run.status === 'failed' ? run.error : null);

export const toPaperclipRuns = (
  activity: PaperclipActivity,
  context: PaperclipRunContext,
): AgentRun[] => {
  const { company, live, agentNames } = activity;
  const cards = shownCards(activity.cards, context);
  const issues = new Map(activity.issues.map((issue) => [issue.id, issue]));
  const issueStatusOf = ({ issueId }: { readonly issueId?: string | null }) =>
    issues.get(issueId ?? '')?.status;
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
      issues.get(run.issueId ?? '')?.title,
      run.issueId ? 'Úloha bez názvu' : 'Beh bez úlohy',
    ),
    code: codeOf(issues.get(run.issueId ?? '')?.identifier),
    project: company.name,
    machine: null,
    url: webLink(
      company.issuePrefix ? `/${company.issuePrefix}/agents/${run.agentId}/runs/${run.id}` : null,
      context.webUrl,
    ),
    updatedAt: toIso(updatedAt),
    work: paperclipWorkOf(company.id, run.issueId),
    agent: agentNames.get(run.agentId) ?? null,
    event: outcome.state === 'failed' ? runEventOf('run', run.id) : null,
    ...outcome,
  });

  const running = live
    .map((run) => ({ run, facts: liveFactsOf(run) }))
    .filter(
      ({ run, facts }) =>
        facts.state === 'working' || (!covered.has(run.id) && !covered.has(run.issueId)),
    )
    .map(({ run, facts }) =>
      toRun(
        run,
        {
          ...facts,
          agent: run.agentName ?? agentNames.get(run.agentId) ?? null,
        },
        run.lastEventAt ?? run.lastOutputAt ?? run.startedAt ?? run.createdAt,
      ),
    );

  const isShown = (run: PaperclipFinishedRun, state: AgentRun['state']): boolean => {
    const updatedAt = finishedAt(run);
    if (state !== 'failed') {
      return isWithinWindow({ state: 'done', updatedAt }, context.now);
    }
    const isResolved = covered.has(run.id) || isClosedIssue(issueStatusOf(run));
    return !isResolved && isWithinWindow({ state, updatedAt }, context.now);
  };

  const finished = newestPerWork(activity.finished)
    .filter((run) => !LIVE_STATUSES.has(run.status) && !liveWork.has(workKey(run)))
    .flatMap((run) => {
      const issueStatus = issueStatusOf(run);
      const reached = finishedStateOf(run.status);
      const isAbandoned = reached === 'working' && isClosedIssue(issueStatus);
      const state = isAbandoned ? 'done' : reached;
      if (state === null || !isShown(run, state)) {
        return [];
      }
      const outcome: Outcome = {
        state,
        detail: isAbandoned ? null : noteOf(run),
        startedAt: run.startedAt ? toIso(run.startedAt) : null,
        ending: state === 'done' ? endingOf(issueStatus, run.status) : null,
      };
      return [toRun(run, outcome, finishedAt(run))];
    });

  return [...cards.map((card) => toCardRun(card, activity, context)), ...running, ...finished];
};
