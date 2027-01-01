import type { InputBook } from './input-book';
import type { LiveTurn } from './live-turn';
import type { HermesRow } from './hermes-work-schemas';
import { isNamedInput, itemsOfRows } from './row-items';
import type { WorkItem } from './work-items';

interface ConversationParts {
  readonly rows: readonly HermesRow[];
  readonly settling: readonly WorkItem[];
  readonly inputs: InputBook;
  readonly turn: LiveTurn;
}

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
  return !isNamedInput(stored.id) && stored.text === live.text;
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

export const conversationItems = ({
  rows,
  settling,
  inputs,
  turn,
}: ConversationParts): WorkItem[] => {
  const stored = itemsOfRows(rows);
  const current = stored.slice(Math.max(0, stored.findLastIndex(isTurnStart)));
  const settled = unstored(current, settling);
  const started = unstored(settled.length === 0 ? current : [], inputs.items(false));
  const live = unstored(started.length + settled.length === 0 ? current : [], turn.items());
  const queued = inputs.items(true).filter((input) => !stored.some(({ id }) => id === input.id));
  return [...stored, ...settled, ...started, ...live, ...queued];
};
