import { type ChatTs, compareChatTs } from '@relay/shared/domain';
import type { ChatMessageTarget, RemoteChatMessage, RemoteChatMessagePage } from '../../../src';

export const isReply = ({ ts, threadTs }: RemoteChatMessage): boolean =>
  threadTs !== null && threadTs !== ts;

export const isTarget = (
  message: RemoteChatMessage,
  { externalId, ts }: ChatMessageTarget,
): boolean => message.externalId === externalId && message.ts === ts;

export const inRange = (ts: ChatTs, oldest: ChatTs | null, latest: ChatTs | null): boolean =>
  (oldest === null || compareChatTs(ts, oldest) > 0) &&
  (latest === null || compareChatTs(ts, latest) < 0);

export const pageOf = (
  messages: readonly RemoteChatMessage[],
  cursor: string | null,
  limit: number,
  unreadable: ReadonlySet<ChatTs>,
): RemoteChatMessagePage => {
  const start = Number(cursor ?? '0');
  const end = start + limit;
  const listed = messages.slice(start, end);
  const readable = listed.filter(({ ts }) => !unreadable.has(ts));
  return {
    messages: readable,
    incomplete: readable.length < listed.length,
    nextCursor: end < messages.length ? String(end) : null,
  };
};
