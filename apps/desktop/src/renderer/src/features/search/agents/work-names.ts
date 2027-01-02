import type { AgentRun, AgentWorkDetail } from '@relay/shared';
import { outputsOf } from '../../agent-work/side/work-blocks';
import { matchesWords } from '../match-words';

export const codeOf = (run: AgentRun, detail: AgentWorkDetail | undefined): string | null =>
  run.code ?? detail?.code ?? null;

export const outputNames = (detail: AgentWorkDetail | undefined): readonly string[] =>
  detail === undefined
    ? []
    : outputsOf(detail).items.map((output) =>
        output.kind === 'document' ? output.title : output.file.name,
      );

export const foundName = (title: string, names: readonly string[], query: string): string | null =>
  matchesWords([title], query) ? null : (names.find((name) => matchesWords([name], query)) ?? null);
