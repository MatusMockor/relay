import { agentAuthorOf, type PaperclipTask } from './paperclip-task';
import type { PaperclipTaskAgent } from './paperclip-work-schemas';

export type ResponsibleAgent =
  | { readonly kind: 'known'; readonly agent: PaperclipTaskAgent }
  | { readonly kind: 'gone' }
  | { readonly kind: 'none' }
  | { readonly kind: 'ambiguous' };

const UNAVAILABLE = new Set(['terminated', 'pending_approval']);

export const isAvailable = ({ status }: PaperclipTaskAgent): boolean => !UNAVAILABLE.has(status);

const moment = (value: string | null | undefined): number => Date.parse(value ?? '') || 0;

const newestRunner = ({ runs, liveRuns }: PaperclipTask): string | null =>
  [...runs, ...liveRuns]
    .sort(
      (left, right) =>
        moment(right.startedAt ?? right.createdAt) - moment(left.startedAt ?? left.createdAt),
    )
    .at(0)?.agentId ?? null;

const newestCommenter = ({ comments }: PaperclipTask): string | null =>
  comments
    .filter(({ deletedAt }) => !deletedAt)
    .map(agentAuthorOf)
    .filter((author) => author !== null)
    .at(-1) ?? null;

const newestWriter = ({ documents }: PaperclipTask): string | null =>
  [...documents]
    .sort((left, right) => moment(right.updatedAt) - moment(left.updatedAt))
    .map((document) => document.updatedByAgentId ?? document.createdByAgentId ?? null)
    .find((writer) => writer !== null) ?? null;

const assignedAgent = ({ issue }: PaperclipTask): string | null =>
  issue.conversationAgentId ??
  issue.assigneeAgentId ??
  issue.executionState?.returnAssignee?.agentId ??
  null;

const named = (task: PaperclipTask, agentId: string): ResponsibleAgent => {
  const agent = task.agents.find(({ id }) => id === agentId);
  return agent === undefined || !isAvailable(agent) ? { kind: 'gone' } : { kind: 'known', agent };
};

export const responsibleAgentOf = (task: PaperclipTask): ResponsibleAgent => {
  const assigned = assignedAgent(task);
  if (assigned !== null) {
    return named(task, assigned);
  }
  const witnesses = new Set(
    [newestRunner(task), newestCommenter(task), newestWriter(task)].filter(
      (agentId) => agentId !== null,
    ),
  );
  if (witnesses.size > 1) {
    return { kind: 'ambiguous' };
  }
  const [only] = witnesses;
  return only === undefined ? { kind: 'none' } : named(task, only);
};
