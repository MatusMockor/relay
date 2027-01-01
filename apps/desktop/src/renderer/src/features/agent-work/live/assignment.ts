import type { AgentWorkDetail, AgentWorkEntry, AgentWorkRef } from '@relay/shared';

export interface WorkParts {
  readonly assignment: readonly AgentWorkEntry[];
  readonly history: readonly AgentWorkEntry[];
}

export const assignmentIdOf = (ref: AgentWorkRef): string | null =>
  ref.source === 'paperclip' ? ref.issueId : null;

export const partsOf = ({ ref, entries }: AgentWorkDetail): WorkParts => {
  const assignmentId = assignmentIdOf(ref);
  return {
    assignment: entries.filter(({ id }) => id === assignmentId),
    history: entries.filter(({ id }) => id !== assignmentId),
  };
};

export const oldestIn = (detail: AgentWorkDetail): string | undefined =>
  partsOf(detail).history[0]?.id;
