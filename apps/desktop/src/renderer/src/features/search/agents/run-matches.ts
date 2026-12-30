import type { AgentOverview, AgentRun, AgentSourceKind } from '@relay/shared';
import { matchesWords } from '../match-words';

const newestFirst = (left: AgentRun, right: AgentRun): number =>
  Date.parse(right.updatedAt) - Date.parse(left.updatedAt) || left.id.localeCompare(right.id);

export const matchingRuns = (
  overview: AgentOverview,
  sources: readonly AgentSourceKind[],
  query: string,
): readonly AgentRun[] =>
  overview
    .filter(({ source }) => sources.includes(source))
    .flatMap(({ runs }) => runs)
    .filter(({ title, project, detail }) => matchesWords([title, project, detail], query))
    .sort(newestFirst);
