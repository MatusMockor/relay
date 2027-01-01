import type { InputBook } from './input-book';
import type { LiveTurn } from './live-turn';
import type { HermesRow } from './hermes-work-schemas';
import { isNamedInput, itemsOfRows } from './row-items';
import type { ToolFailures } from './tool-failures';
import type { WorkItem } from './work-items';

interface ConversationParts {
  readonly rows: readonly HermesRow[];
  readonly settling: readonly WorkItem[];
  readonly inputs: InputBook;
  readonly turn: LiveTurn;
  readonly failures: ToolFailures;
}

const withFailure = (item: WorkItem, failures: ToolFailures): WorkItem =>
  item.kind === 'tool' && failures.has(item.id) ? { ...item, state: 'failed' } : item;

const isTurnStart = (item: WorkItem): boolean => item.kind === 'message' && item.author === 'me';

const isSame = (stored: WorkItem, live: WorkItem): boolean => {
  if (stored.id === live.id) {
    return true;
  }
  if (stored.kind !== 'message' || live.kind !== 'message' || stored.author !== live.author) {
    return false;
  }
  if (live.author === 'agent') {
    return stored.text.trim().endsWith(live.text.replace(/^… /, '').trim());
  }
  return (
    !isNamedInput(stored.id) &&
    stored.text === live.text &&
    stored.files.join('\n') === live.files.join('\n')
  );
};

const unstored = (stored: readonly WorkItem[], live: readonly WorkItem[]): WorkItem[] => {
  const isStored = live.map((item) => stored.some((known) => isSame(known, item)));
  const reached = isStored.lastIndexOf(true);
  return live.filter(
    (item, index) =>
      isStored[index] === false &&
      (index > reached || (item.kind === 'tool' && item.state === 'running')),
  );
};

export const endsInterrupted = (rows: readonly HermesRow[]): boolean =>
  rows
    .slice(rows.findLastIndex(({ role }) => role === 'user') + 1)
    .some(({ display_metadata: metadata }) => metadata?.interrupted === true);

export const conversationItems = ({
  rows,
  settling,
  inputs,
  turn,
  failures,
}: ConversationParts): WorkItem[] => {
  const stored = itemsOfRows(rows).map((item) => withFailure(item, failures));
  const current = stored.slice(Math.max(0, stored.findLastIndex(isTurnStart)));
  const settled = unstored(current, settling);
  const started = unstored(settled.length === 0 ? current : [], inputs.items(false));
  const live = unstored(started.length + settled.length === 0 ? current : [], turn.items());
  const queued = inputs.items(true).filter((input) => !stored.some(({ id }) => id === input.id));
  return [...stored, ...settled, ...started, ...live, ...queued];
};
