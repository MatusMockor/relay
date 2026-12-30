import { type ChatConversationEntry, foldText, isChatChannel } from '@relay/client';
import {
  type ChatBroadcastRange,
  type ChatConversationKind,
  type ChatMember,
  type ChatReference,
  parseChatConversationId,
} from '@relay/shared';

export interface MentionOption {
  readonly key: string;
  readonly name: string;
  readonly label: string;
  readonly reference: ChatReference;
  readonly avatarUrl: string | null;
  readonly kind: ChatConversationKind | null;
  readonly warning: string | null;
}

export interface MentionSources {
  readonly people: readonly MentionOption[];
  readonly everyone: readonly MentionOption[];
  readonly conversations: readonly MentionOption[];
}

export const EVERYONE_WARNING = 'Upozorní všetkých';
export const MAX_MENTION_OPTIONS = 8;

const RANGES: readonly ChatBroadcastRange[] = ['here', 'channel', 'everyone'];

const byName = (left: MentionOption, right: MentionOption): number =>
  left.name.localeCompare(right.name, 'sk');

export const personOptions = (members: readonly ChatMember[]): readonly MentionOption[] =>
  members
    .map((member) => ({
      key: member.id,
      name: member.displayName,
      label: `@${member.displayName}`,
      reference: { type: 'member' as const, memberId: member.id },
      avatarUrl: member.avatarUrl,
      kind: null,
      warning: null,
    }))
    .sort(byName);

export const conversationOptions = (
  entries: readonly ChatConversationEntry[],
  connectionId: string,
): readonly MentionOption[] =>
  entries
    .map((entry) => entry.conversation)
    .filter((item) => item.connectionId === connectionId && isChatChannel(item))
    .map((item) => ({
      key: item.id,
      name: item.name,
      label: `#${item.name}`,
      reference: {
        type: 'conversation' as const,
        externalId: parseChatConversationId(item.id).externalId,
      },
      avatarUrl: null,
      kind: item.kind,
      warning: null,
    }))
    .sort(byName);

export const everyoneOptions = (kind: ChatConversationKind): readonly MentionOption[] =>
  kind === 'direct'
    ? []
    : RANGES.map((range) => ({
        key: range,
        name: range,
        label: `@${range}`,
        reference: { type: 'broadcast' as const, range },
        avatarUrl: null,
        kind: null,
        warning: EVERYONE_WARNING,
      }));

const rankOf = (name: string, query: string): number => {
  const candidate = foldText(name);
  if (candidate.startsWith(query)) {
    return 0;
  }
  if (candidate.split(/[\s._-]+/).some((word) => word.startsWith(query))) {
    return 1;
  }
  return candidate.includes(query) ? 2 : Infinity;
};

const matching = (options: readonly MentionOption[], query: string): readonly MentionOption[] =>
  options
    .map((option) => ({ option, rank: rankOf(option.name, query) }))
    .filter(({ rank }) => rank !== Infinity)
    .sort((left, right) => left.rank - right.rank)
    .slice(0, MAX_MENTION_OPTIONS)
    .map(({ option }) => option);

export const mentionOptions = (
  sources: MentionSources,
  trigger: string,
  typed: string,
): readonly MentionOption[] => {
  const query = foldText(typed);
  if (trigger === '#') {
    return matching(sources.conversations, query);
  }
  const everyone = sources.everyone.filter((option) => option.name.startsWith(query));
  return [...matching(sources.people, query), ...everyone];
};
