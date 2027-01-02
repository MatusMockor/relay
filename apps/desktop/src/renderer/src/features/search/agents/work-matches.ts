import {
  type AgentOverview,
  type AgentRun,
  type AgentSourceKind,
  type AgentWorkDetail,
  type AgentWorkHit,
  agentWorkKeyOf,
} from '@relay/shared';
import { matchesWords } from '../match-words';
import { codeOf, foundName, outputNames } from './work-names';

export interface RunMatch {
  readonly kind: 'run';
  readonly run: AgentRun;
  readonly code: string | null;
  readonly file: string | null;
}

export interface HitMatch {
  readonly kind: 'work';
  readonly hit: AgentWorkHit;
  readonly file: string | null;
}

export type WorkMatch = RunMatch | HitMatch;

const timeOf = (match: WorkMatch): number => {
  const at = match.kind === 'run' ? match.run.updatedAt : match.hit.at;
  return at === null ? 0 : Date.parse(at);
};

export const workKeyOfMatch = (match: WorkMatch): string | null => {
  const ref = match.kind === 'run' ? match.run.work : match.hit.ref;
  return ref === null ? null : agentWorkKeyOf(ref);
};

const idOf = (match: WorkMatch): string =>
  match.kind === 'run' ? match.run.id : agentWorkKeyOf(match.hit.ref);

export const newestFirst = (left: WorkMatch, right: WorkMatch): number =>
  timeOf(right) - timeOf(left) || idOf(left).localeCompare(idOf(right));

const runMatch = (
  run: AgentRun,
  detail: AgentWorkDetail | undefined,
  query: string,
): WorkMatch[] => {
  const code = codeOf(run, detail);
  const names = outputNames(detail);
  const { title, project, agent, need } = run;
  const parts = [title, project, run.detail, agent, need?.text ?? null, code, ...names];
  return matchesWords(parts, query)
    ? [{ kind: 'run', run, code, file: foundName(title, names, query) }]
    : [];
};

const detailMatch = (detail: AgentWorkDetail, query: string): WorkMatch[] => {
  const { ref, title, place, code, updatedAt, state, agent } = detail;
  const names = outputNames(detail);
  return matchesWords([title, place, code, agent?.name ?? null, ...names], query)
    ? [
        {
          kind: 'work',
          hit: { ref, title, place, code, at: updatedAt, state },
          file: foundName(title, names, query),
        },
      ]
    : [];
};

export const matchingWork = (
  overview: AgentOverview,
  details: readonly AgentWorkDetail[],
  sources: readonly AgentSourceKind[],
  query: string,
): readonly WorkMatch[] => {
  const kept = new Map(
    details
      .filter(({ ref }) => sources.includes(ref.source))
      .map((detail) => [agentWorkKeyOf(detail.ref), detail]),
  );
  const runs = overview
    .filter(({ source }) => sources.includes(source))
    .flatMap((snapshot) => snapshot.runs);
  const listed = new Set(runs.flatMap(({ work }) => (work === null ? [] : [agentWorkKeyOf(work)])));
  const found = [
    ...runs.flatMap((run) =>
      runMatch(run, run.work === null ? undefined : kept.get(agentWorkKeyOf(run.work)), query),
    ),
    ...[...kept]
      .filter(([key]) => !listed.has(key))
      .flatMap(([, detail]) => detailMatch(detail, query)),
  ];
  return found.sort(newestFirst);
};
