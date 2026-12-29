import type { AccountScope } from '@relay/client';
import type { SplitEntry, ThreadDetail } from '@relay/shared';
import { type Folder, folderKey, UNIFIED } from '../../state/folders';
import { ALL_ACCOUNTS_DIGIT } from '../folders/account-shortcut';
import { UNIFIED_G } from '../shell/split-keys';

const isElement = (target: EventTarget | null): target is HTMLElement =>
  target !== null && 'tagName' in target;

export const isTyping = (target: EventTarget | null): boolean => {
  if (!isElement(target)) {
    return false;
  }
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
};

const G_VIEWS: Readonly<Record<string, Folder>> = {
  i: { kind: 'inbox', splitId: null },
  u: { kind: 'view', view: 'tasks' },
  h: { kind: 'view', view: 'reminders' },
  e: { kind: 'view', view: 'done' },
  a: { kind: 'view', view: 'archive' },
  t: { kind: 'view', view: 'sent' },
  s: { kind: 'view', view: 'sent' },
  d: { kind: 'view', view: 'drafts' },
  n: { kind: 'view', view: 'scheduled' },
  p: { kind: 'view', view: 'spam' },
  k: { kind: 'view', view: 'trash' },
};

export const gFolder = (key: string, chat: boolean): Folder | undefined =>
  chat && key === UNIFIED_G.toLowerCase() ? UNIFIED : G_VIEWS[key];

export const tabFolders = (splits: readonly SplitEntry[]): Folder[] => [
  { kind: 'inbox', splitId: null },
  { kind: 'view', view: 'tasks' },
  ...splits.map((split) => ({ kind: 'inbox' as const, splitId: split.id })),
];

export const cycleFolder = (folders: readonly Folder[], current: Folder, delta: number): Folder => {
  const index = folders.findIndex((folder) => folderKey(folder) === folderKey(current));
  if (index < 0) {
    return folders[0] ?? current;
  }
  return folders[(index + delta + folders.length) % folders.length] ?? current;
};

export const scopeForDigit = (
  digit: number,
  accountIds: readonly string[],
): AccountScope | null => {
  if (digit === ALL_ACCOUNTS_DIGIT) {
    return accountIds.length > 1 ? 'all' : null;
  }
  return (accountIds[digit - 1] as AccountScope | undefined) ?? null;
};

export const suggestionAt = (detail: ThreadDetail | undefined, index: number): string | null =>
  detail?.replySuggestions[index]?.body ?? null;
