import type { AgentWorkAuthor, AgentWorkDetail, AgentWorkEntry } from '@relay/shared';
import { SOURCE_NAME } from '../../agents/source-meta';
import { dayLabel } from '../../messenger/entries/day-label';
import { assignmentIdOf, partsOf } from '../live/assignment';
import { type FeedDraft, FeedDrafts } from './feed-drafts';

export type { WorkContent } from './feed-drafts';

export interface WorkItemRow extends FeedDraft {
  readonly kind: 'item';
  readonly grouped: boolean;
  readonly assignment: boolean;
  readonly waiting: boolean;
}

export interface WorkDayRow {
  readonly kind: 'day';
  readonly key: string;
  readonly label: string;
}

export type WorkRow = WorkItemRow | WorkDayRow;

interface BuiltRows {
  readonly draft: FeedDraft;
  readonly day: string | null;
  readonly rows: readonly WorkRow[];
}

const GROUP_MS = 5 * 60_000;
export const WORKING_KEY = 'working';

const agentOf = ({ agent, ref }: AgentWorkDetail): AgentWorkAuthor => ({
  kind: 'agent',
  name: agent?.name ?? SOURCE_NAME[ref.source],
});

const isGrouped = (row: FeedDraft, previous: FeedDraft | undefined): boolean =>
  previous !== undefined &&
  previous.author.kind === row.author.kind &&
  previous.author.name === row.author.name &&
  (previous.at === null ||
    row.at === null ||
    Math.abs(Date.parse(row.at) - Date.parse(previous.at)) < GROUP_MS);

const showsWork = (row: FeedDraft | undefined): boolean =>
  row !== undefined &&
  (row.steps.some(({ state }) => state === 'running') ||
    (row.content?.kind === 'message' && row.content.streaming));

const workingDraft = (
  detail: AgentWorkDetail,
  last: FeedDraft | undefined,
): readonly FeedDraft[] =>
  detail.working && !showsWork(last)
    ? [{ key: WORKING_KEY, author: agentOf(detail), at: null, steps: [], content: null }]
    : [];

export const entriesInFeed = (detail: AgentWorkDetail): readonly AgentWorkEntry[] =>
  detail.hasEarlier ? partsOf(detail).history : detail.entries;

export const isInFeed = (detail: AgentWorkDetail, entryId: string): boolean =>
  entriesInFeed(detail).some(({ id }) => id === entryId);

const isWaiting = ({ key, content, steps }: FeedDraft): boolean =>
  key === WORKING_KEY && content === null && steps.length === 0;

export class FeedRows {
  private readonly drafts = new FeedDrafts();
  private built: readonly BuiltRows[] = [];
  private rows: readonly WorkRow[] = [];
  private today: Date | null = null;

  of(detail: AgentWorkDetail, now: Date): readonly WorkRow[] {
    const drafts = this.drafts.of(entriesInFeed(detail), agentOf(detail));
    const all = [...drafts, ...workingDraft(detail, drafts.at(-1))];
    const kept = this.unchanged(all, now);
    if (kept.length === all.length && kept.length === this.built.length) {
      return this.rows;
    }
    const built = [...kept];
    const assignmentId = assignmentIdOf(detail.ref);
    all.slice(kept.length).forEach((draft) => {
      built.push(builtRows(draft, built.at(-1), assignmentId, now));
    });
    this.built = built;
    this.today = now;
    this.rows = built.flatMap(({ rows }) => rows);
    return this.rows;
  }

  private unchanged(drafts: readonly FeedDraft[], now: Date): readonly BuiltRows[] {
    if (now !== this.today) {
      return [];
    }
    const changed = this.built.findIndex(({ draft }, index) => draft !== drafts[index]);
    return changed < 0 ? this.built : this.built.slice(0, changed);
  }
}

const builtRows = (
  draft: FeedDraft,
  previous: BuiltRows | undefined,
  assignmentId: string | null,
  now: Date,
): BuiltRows => {
  const before = previous?.day ?? null;
  const day = draft.at === null ? before : dayLabel(draft.at, now);
  const startsDay = day !== null && day !== before;
  const item: WorkItemRow = {
    ...draft,
    kind: 'item',
    grouped: !startsDay && isGrouped(draft, previous?.draft),
    assignment: draft.content?.id === assignmentId,
    waiting: isWaiting(draft),
  };
  const rows: readonly WorkRow[] = startsDay
    ? [{ kind: 'day', key: `day:${draft.key}`, label: day }, item]
    : [item];
  return { draft, day, rows };
};
