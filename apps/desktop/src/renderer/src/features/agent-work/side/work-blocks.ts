import type {
  AgentWorkDetail,
  AgentWorkMessage,
  AgentWorkOutput,
  AgentWorkOutputs,
  AgentWorkRef,
} from '@relay/shared';
import { assignmentIdOf } from '../live/assignment';

export type WorkFileOutput = Extract<AgentWorkOutput, { readonly kind: 'file' }>;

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
  entries.findLast(
    (entry): entry is AgentWorkMessage => isSaying(entry) && entry.author.kind === 'agent',
  ) ?? null;

export const ASSIGNMENT_TITLE: Readonly<Record<AgentWorkRef['source'], string>> = {
  hermes: 'Tvoja posledná správa',
  paperclip: 'Zadanie',
};

const loadedOutputs = ({ entries }: AgentWorkDetail): readonly AgentWorkOutput[] =>
  entries.flatMap((entry): AgentWorkOutput[] => {
    if (entry.kind === 'document') {
      return [{ kind: 'document', key: entry.key, title: entry.title, at: entry.at }];
    }
    return entry.kind === 'message'
      ? entry.files.map((file) => ({ kind: 'file', file, entryId: entry.id, at: entry.at }))
      : [];
  });

export const outputKeyOf = (output: AgentWorkOutput): string =>
  output.kind === 'document' ? `document:${output.key}` : `file:${output.file.id}`;

const momentOf = ({ at }: AgentWorkOutput): number => (at === null ? 0 : Date.parse(at));

export const outputsOf = (detail: AgentWorkDetail): AgentWorkOutputs => {
  const all = [...loadedOutputs(detail), ...detail.outputs.items];
  const unique = new Map(all.map((output) => [outputKeyOf(output), output]));
  return {
    items: [...unique.values()]
      .toReversed()
      .sort((left, right) => momentOf(right) - momentOf(left)),
    complete: detail.outputs.complete || !detail.hasEarlier,
  };
};
