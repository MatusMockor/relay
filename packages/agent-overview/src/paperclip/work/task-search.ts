import { type AgentWorkHit, type AgentWorkSearch, MAX_AGENT_WORK_HITS } from '@relay/shared/domain';
import { AgentSourceError } from '../../core/agent-source-error';
import { titleOf } from '../../core/text';
import { toIso } from '../../core/timestamp';
import type { PaperclipCompany } from '../paperclip-schemas';
import { refOfIssue } from './paperclip-task';
import type { PaperclipWorkReads } from './paperclip-work-reads';
import type { PaperclipFound } from './paperclip-work-schemas';

interface ScoredHit {
  readonly score: number;
  readonly hit: AgentWorkHit;
}

interface CompanyHits {
  readonly found: readonly ScoredHit[];
  readonly isComplete: boolean;
}

const NOTHING: CompanyHits = { found: [], isComplete: false };

const momentOf = ({ hit }: ScoredHit): number => Date.parse(hit.at ?? '') || 0;

const toHit = (
  { score, updatedAt, issue, artifact }: PaperclipFound,
  { id: companyId, name }: PaperclipCompany,
): ScoredHit[] => {
  const shared = { place: name, at: updatedAt ? toIso(updatedAt) : null };
  if (issue) {
    const hit: AgentWorkHit = {
      ...shared,
      ref: refOfIssue({ id: issue.id, companyId }),
      title: titleOf(issue.title),
      code: issue.identifier ?? null,
      state: issue.status === 'done' ? 'done' : null,
    };
    return [{ score, hit }];
  }
  if (!artifact) {
    return [];
  }
  const hit: AgentWorkHit = {
    ...shared,
    ref: refOfIssue({ id: artifact.issueId, companyId }),
    title: titleOf(artifact.issueTitle),
    code: artifact.issueIdentifier ?? null,
    state: null,
  };
  return [{ score, hit }];
};

const taskIdOf = ({ issue, artifact }: PaperclipFound): string | undefined =>
  issue?.id ?? artifact?.issueId;

const onePerTask = (results: readonly PaperclipFound[]): PaperclipFound[] => {
  const byTask = new Map<string | undefined, PaperclipFound>();
  const tasksFirst = [
    ...results.filter(({ issue }) => issue),
    ...results.filter(({ issue }) => !issue),
  ];
  tasksFirst.forEach((result) => {
    const id = taskIdOf(result);
    const known = byTask.get(id);
    const score = Math.max(result.score, known?.score ?? 0);
    byTask.set(id, { ...(known ?? result), score });
  });
  return [...byTask.values()];
};

const searchCompany = async (
  reads: PaperclipWorkReads,
  company: PaperclipCompany,
  query: string,
): Promise<CompanyHits> => {
  const { results, hasMore } = await reads.search(company.id, query);
  return {
    found: onePerTask(results).flatMap((result) => toHit(result, company)),
    isComplete: !hasMore,
  };
};

export const searchTasks = async (
  reads: PaperclipWorkReads,
  query: string,
): Promise<AgentWorkSearch> => {
  const companies = (await reads.companies()).filter(({ status }) => status !== 'archived');
  const failures: AgentSourceError[] = [];
  const answers = await Promise.all(
    companies.map((company) =>
      searchCompany(reads, company, query).catch((error: unknown) => {
        if (!(error instanceof AgentSourceError)) {
          throw error;
        }
        failures.push(error);
        return NOTHING;
      }),
    ),
  );
  const [failure] = failures;
  if (failure !== undefined && failures.length === companies.length) {
    throw failure;
  }
  const found = answers
    .flatMap((answer) => answer.found)
    .sort((left, right) => right.score - left.score || momentOf(right) - momentOf(left));
  return {
    hits: found.slice(0, MAX_AGENT_WORK_HITS).map(({ hit }) => hit),
    complete: answers.every(({ isComplete }) => isComplete) && found.length <= MAX_AGENT_WORK_HITS,
  };
};
