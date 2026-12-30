import type { ContextMenuItem, ThreadSummary } from '@relay/shared';
import { LAUNCHER_TITLE } from '../launcher/launcher-labels';

const entry = (id: string, label: string): ContextMenuItem => ({
  type: 'item',
  id,
  label,
  enabled: true,
});

const SEPARATOR: ContextMenuItem = { type: 'separator' };
const REMIND = entry('remind', 'Pripomenúť…');
const TRASH = entry('trash', 'Presunúť do koša');
const LAUNCH = entry('launch', `${LAUNCHER_TITLE}…`);
const RULE = entry('rule', 'Vytvoriť pravidlo z mailu…');

const DEFAULT_ITEMS: readonly ContextMenuItem[] = [
  entry('done', 'Hotovo'),
  REMIND,
  SEPARATOR,
  TRASH,
];

const VIEW_ITEMS: Readonly<Record<string, readonly ContextMenuItem[]>> = {
  done: [entry('done', 'Vrátiť do Doručenej pošty'), SEPARATOR, TRASH],
  trash: [entry('done', 'Obnoviť')],
  spam: [entry('spam', 'Nie je spam'), SEPARATOR, TRASH],
  sent: [SEPARATOR, TRASH],
};

const readToggle = (thread: ThreadSummary): ContextMenuItem =>
  thread.unread
    ? entry('read', 'Označiť ako prečítané')
    : entry('unread', 'Označiť ako neprečítané');

export const threadMenuItems = (
  view: string,
  thread: ThreadSummary,
  launcher = false,
): ContextMenuItem[] => [
  readToggle(thread),
  ...(VIEW_ITEMS[view] ?? DEFAULT_ITEMS),
  SEPARATOR,
  RULE,
  ...(launcher ? [LAUNCH] : []),
];
