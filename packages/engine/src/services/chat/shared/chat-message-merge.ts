import type { ChatMessageRecord } from '../../../model/chat';

export type ChatMessageSource = 'page' | 'stalePage' | 'live';

const editedTime = (message: ChatMessageRecord): number =>
  message.editedAt === null ? 0 : Date.parse(message.editedAt);

const keepNewerText = (
  stored: ChatMessageRecord,
  incoming: ChatMessageRecord,
): ChatMessageRecord => {
  if (editedTime(incoming) >= editedTime(stored)) {
    return incoming;
  }
  const { text, blocks, editedAt, mentionsSelf } = stored;
  return { ...incoming, text, blocks, editedAt, mentionsSelf };
};

const keepOmittedDetails = (
  stored: ChatMessageRecord,
  incoming: ChatMessageRecord,
): ChatMessageRecord => ({
  ...incoming,
  reactions: incoming.reactions.length === 0 ? stored.reactions : incoming.reactions,
  replyCount: incoming.replyCount === 0 ? stored.replyCount : incoming.replyCount,
  latestReplyAt: incoming.latestReplyAt ?? stored.latestReplyAt,
});

const keepStoredDetails = (
  { reactions, replyCount, latestReplyAt }: ChatMessageRecord,
  incoming: ChatMessageRecord,
): ChatMessageRecord => ({ ...incoming, reactions, replyCount, latestReplyAt });

export const mergeChatMessage = (
  stored: ChatMessageRecord | null,
  incoming: ChatMessageRecord,
  source: ChatMessageSource,
): ChatMessageRecord => {
  if (stored === null) {
    return incoming;
  }
  const merged = { ...keepNewerText(stored, incoming), awaitsOwner: stored.awaitsOwner };
  if (source === 'stalePage') {
    return keepStoredDetails(stored, merged);
  }
  return source === 'live' ? keepOmittedDetails(stored, merged) : merged;
};

const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  return Object.entries(value)
    .filter(([, entry]) => entry !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : 1))
    .map(([key, entry]) => [key, canonical(entry)]);
};

export const isSameChatMessage = (left: ChatMessageRecord | null, right: ChatMessageRecord) =>
  left !== null && JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
