import type { DiscordCheck, DiscordShortcut } from '@relay/shared';
import { matchesWords } from '../match-words';

export type DiscordHit =
  | { readonly kind: 'shortcut'; readonly shortcut: DiscordShortcut }
  | { readonly kind: 'check'; readonly check: DiscordCheck };

export const checkTitle = ({ excerpt, channelName }: DiscordCheck): string => {
  const text = excerpt?.replace(/\s+/g, ' ').trim() ?? '';
  if (text !== '') {
    return text;
  }
  return channelName === null ? 'Kontrola z Discordu' : `Kontrola z #${channelName}`;
};

const newestFirst = (left: DiscordCheck, right: DiscordCheck): number =>
  Date.parse(right.startedAt) - Date.parse(left.startedAt) || left.key.localeCompare(right.key);

export const matchingDiscord = (
  shortcuts: readonly DiscordShortcut[],
  checks: readonly DiscordCheck[],
  query: string,
): readonly DiscordHit[] => [
  ...shortcuts
    .filter(({ label }) => matchesWords([label], query))
    .map((shortcut) => ({ kind: 'shortcut' as const, shortcut })),
  ...checks
    .filter((check) => matchesWords([checkTitle(check), check.channelName, check.project], query))
    .sort(newestFirst)
    .map((check) => ({ kind: 'check' as const, check })),
];
