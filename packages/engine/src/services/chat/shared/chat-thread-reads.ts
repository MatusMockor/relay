import type { ChatTs } from '@relay/shared/domain';
import type { ChatMessageRecord, RemoteChatMessage } from '../../../model/chat';
import type { ChatThreadReads } from '../../../ports/chat';
import { laterChatTs } from './chat-ts';

type Position = readonly [ChatTs, ChatTs];

const reportedPositions = (messages: readonly RemoteChatMessage[]): Position[] =>
  messages.flatMap(({ ts, threadReadTs }) =>
    threadReadTs === null ? [] : [[ts, threadReadTs] as const],
  );

const answeredPositions = (records: readonly ChatMessageRecord[]): Position[] =>
  records.flatMap(({ ts, threadTs, isOwn }) =>
    threadTs === null || !isOwn ? [] : [[threadTs, ts] as const],
  );

export const threadReadsOf = (
  messages: readonly RemoteChatMessage[],
  records: readonly ChatMessageRecord[],
): ChatThreadReads => {
  const reads = new Map<ChatTs, ChatTs>();
  [...reportedPositions(messages), ...answeredPositions(records)].forEach(([threadTs, ts]) => {
    reads.set(threadTs, laterChatTs(reads.get(threadTs) ?? null, ts) ?? ts);
  });
  return reads;
};
