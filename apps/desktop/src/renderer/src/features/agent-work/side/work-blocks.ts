import type { AgentWorkDetail, AgentWorkFile, AgentWorkMessage, AgentWorkRef } from '@relay/shared';
import { assignmentIdOf } from '../live/assignment';

export interface WorkDocumentOutput {
  readonly kind: 'document';
  readonly key: string;
  readonly title: string;
  readonly at: string | null;
}

export interface WorkFileOutput {
  readonly kind: 'file';
  readonly file: AgentWorkFile;
  readonly entryId: string | null;
  readonly at: string | null;
}

export type WorkOutput = WorkDocumentOutput | WorkFileOutput;

export interface WorkOutputs {
  readonly items: readonly WorkOutput[];
  readonly complete: boolean;
}

const isSaying = (entry: AgentWorkDetail['entries'][number]): entry is AgentWorkMessage =>
  entry.kind === 'message' && entry.markdown.trim() !== '';

export const assignmentOf = ({ ref, entries }: AgentWorkDetail): AgentWorkMessage | null => {
  const id = assignmentIdOf(ref);
  return (
    entries
      .filter(isSaying)
      .findLast((message) => (id === null ? message.author.kind === 'me' : message.id === id)) ??
    null
  );
};

export const lastAnswerOf = ({ entries }: AgentWorkDetail): AgentWorkMessage | null =>
  entries.filter(isSaying).findLast(({ author }) => author.kind === 'agent') ?? null;

export const ASSIGNMENT_TITLE: Readonly<Record<AgentWorkRef['source'], string>> = {
  hermes: 'Tvoja posledná správa',
  paperclip: 'Zadanie',
};

const loadedOutputs = ({ entries }: AgentWorkDetail): readonly WorkOutput[] =>
  entries.flatMap((entry): WorkOutput[] => {
    if (entry.kind === 'document') {
      return [{ kind: 'document', key: entry.key, title: entry.title, at: entry.at }];
    }
    return entry.kind === 'message'
      ? entry.files.map((file) => ({ kind: 'file', file, entryId: entry.id, at: entry.at }))
      : [];
  });

export const outputKeyOf = (output: WorkOutput): string =>
  output.kind === 'document' ? `document:${output.key}` : `file:${output.file.id}`;

const momentOf = ({ at }: WorkOutput): number => (at === null ? 0 : Date.parse(at));

export const outputsOf = (detail: AgentWorkDetail): WorkOutputs => {
  const unique = new Map(loadedOutputs(detail).map((output) => [outputKeyOf(output), output]));
  return {
    items: [...unique.values()].reverse().sort((left, right) => momentOf(right) - momentOf(left)),
    complete: !detail.hasEarlier,
  };
};
