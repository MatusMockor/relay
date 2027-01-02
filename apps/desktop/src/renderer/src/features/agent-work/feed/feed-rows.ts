import type {
  AgentWorkAuthor,
  AgentWorkDetail,
  AgentWorkDocumentCard,
  AgentWorkEntry,
  AgentWorkMessage,
  AgentWorkStep,
} from '@relay/shared';
import { SOURCE_NAME } from '../../agents/source-meta';
import { dayLabel } from '../../messenger/entries/day-label';
import { assignmentIdOf, partsOf } from '../live/assignment';

export type WorkContent = AgentWorkMessage | AgentWorkDocumentCard;

export interface WorkItemRow {
  readonly kind: 'item';
  readonly key: string;
  readonly author: AgentWorkAuthor;
  readonly at: string | null;
  readonly grouped: boolean;
  readonly assignment: boolean;
  readonly waiting: boolean;
  readonly steps: readonly AgentWorkStep[];
  readonly content: WorkContent | null;
}

export interface WorkDayRow {
  readonly kind: 'day';
  readonly key: string;
  readonly label: string;
}

export type WorkRow = WorkItemRow | WorkDayRow;

type Draft = Pick<WorkItemRow, 'key' | 'author' | 'at' | 'steps' | 'content'>;

const GROUP_MS = 5 * 60_000;
export const WORKING_KEY = 'working';

const agentOf = ({ agent, ref }: AgentWorkDetail): AgentWorkAuthor => ({
  kind: 'agent',
  name: agent?.name ?? SOURCE_NAME[ref.source],
});

const stepsRow = (steps: readonly AgentWorkStep[], author: AgentWorkAuthor): Draft[] => {
  const first = steps[0];
  return first === undefined ? [] : [{ key: first.id, author, at: first.at, steps, content: null }];
};

const isPresentNote = ({ at, detail }: AgentWorkStep): boolean => at === null && detail === null;

const contentRow = (
  content: WorkContent,
  steps: readonly AgentWorkStep[],
  agent: AgentWorkAuthor,
): Draft[] => {
  const author = content.kind === 'message' ? content.author : agent;
  if (author.kind !== 'agent') {
    return [
      ...stepsRow(
        steps.filter((step) => !isPresentNote(step)),
        agent,
      ),
      ...stepsRow(steps.filter(isPresentNote), agent),
      { key: content.id, author, at: content.at, steps: [], content },
    ];
  }
  const first = steps[0];
  return [{ key: first?.id ?? content.id, author, at: first?.at ?? content.at, steps, content }];
};

const draftsOf = (entries: readonly AgentWorkEntry[], agent: AgentWorkAuthor): readonly Draft[] => {
  const { rows, steps } = entries.reduce<{
    readonly rows: Draft[];
    readonly steps: readonly AgentWorkStep[];
  }>(
    (state, entry) => {
      if (entry.kind === 'step') {
        return { ...state, steps: [...state.steps, entry] };
      }
      state.rows.push(...contentRow(entry, state.steps, agent));
      return { rows: state.rows, steps: [] };
    },
    { rows: [], steps: [] },
  );
  return [...rows, ...stepsRow(steps, agent)];
};

const isGrouped = (row: Draft, previous: Draft | undefined): boolean =>
  previous !== undefined &&
  previous.author.kind === row.author.kind &&
  previous.author.name === row.author.name &&
  (previous.at === null ||
    row.at === null ||
    Math.abs(Date.parse(row.at) - Date.parse(previous.at)) < GROUP_MS);

const showsWork = (row: Draft | undefined): boolean =>
  row !== undefined &&
  (row.steps.some(({ state }) => state === 'running') ||
    (row.content?.kind === 'message' && row.content.streaming));

const workingRow = (detail: AgentWorkDetail, last: Draft | undefined): Draft[] =>
  detail.working && !showsWork(last)
    ? [{ key: WORKING_KEY, author: agentOf(detail), at: null, steps: [], content: null }]
    : [];

export const isInFeed = (detail: AgentWorkDetail, entryId: string): boolean =>
  shownEntries(detail).some(({ id }) => id === entryId);

const shownEntries = (detail: AgentWorkDetail): readonly AgentWorkEntry[] =>
  detail.hasEarlier ? partsOf(detail).history : detail.entries;

export const workRowsOf = (detail: AgentWorkDetail, now: Date): readonly WorkRow[] => {
  const assignmentId = assignmentIdOf(detail.ref);
  const drafts = draftsOf(shownEntries(detail), agentOf(detail));
  const all = [...drafts, ...workingRow(detail, drafts.at(-1))];
  let day: string | null = null;
  return all.flatMap((row, index): WorkRow[] => {
    const label = row.at === null ? day : dayLabel(row.at, now);
    const startsDay = label !== null && label !== day;
    day = label;
    const item: WorkItemRow = {
      ...row,
      kind: 'item',
      grouped: !startsDay && isGrouped(row, all[index - 1]),
      assignment: row.content?.id === assignmentId,
      waiting: row.key === WORKING_KEY && row.content === null && row.steps.length === 0,
    };
    return startsDay ? [{ kind: 'day', key: `day:${row.key}`, label }, item] : [item];
  });
};
