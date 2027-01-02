import type { AgentRun, AgentWorkDetail } from '@relay/shared';
import { outputsOf } from '../../agent-work/side/work-blocks';
import { matchesWords } from '../match-words';

const TASK_PATH = /\/issues\/([a-z][a-z0-9]*-\d+)$/i;

const codeInAddress = ({ source, url }: AgentRun): string | null =>
  source === 'paperclip' && url !== null
    ? (TASK_PATH.exec(new URL(url).pathname)?.[1] ?? null)
    : null;

export const codeOf = (run: AgentRun, detail: AgentWorkDetail | undefined): string | null =>
  detail?.code ?? codeInAddress(run);

export const outputNames = (detail: AgentWorkDetail | undefined): readonly string[] =>
  detail === undefined
    ? []
    : outputsOf(detail).items.map((output) =>
        output.kind === 'document' ? output.title : output.file.name,
      );

export const foundName = (title: string, names: readonly string[], query: string): string | null =>
  matchesWords([title], query) ? null : (names.find((name) => matchesWords([name], query)) ?? null);
