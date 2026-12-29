import { useMarkChatRead } from '@relay/client/react';
import { type ChatMessage, type ChatTs, compareChatTs, isUnreadChatMessage } from '@relay/shared';
import { useEffect, useRef } from 'react';
import { useMessenger } from '../state/messenger-context';
import { useWindowActive } from './use-window-active';

export const READ_DELAY_MS = 1_000;

const isNewer = (ts: ChatTs, than: ChatTs | null): boolean =>
  than === null || compareChatTs(ts, than) > 0;

const newestToRead = (
  messages: readonly ChatMessage[],
  lastReadTs: ChatTs | null,
): ChatTs | null => {
  const newest = messages.at(-1);
  if (newest === undefined || !isNewer(newest.ts, lastReadTs)) {
    return null;
  }
  return messages.some((message) => isUnreadChatMessage(message, lastReadTs)) ? newest.ts : null;
};

export const useReadMarker = (messages: readonly ChatMessage[], atEnd: boolean): void => {
  const { connection, conversation } = useMessenger();
  const { mutate } = useMarkChatRead();
  const windowActive = useWindowActive();
  const requested = useRef<ChatTs | null>(null);
  const { id: conversationId, lastReadTs } = conversation;
  const ts = newestToRead(messages, lastReadTs);
  const reading = connection.canWrite && windowActive && atEnd;
  useEffect(() => {
    if (!reading || ts === null || !isNewer(ts, requested.current)) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      requested.current = ts;
      mutate({ conversationId, ts });
    }, READ_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [conversationId, mutate, reading, ts]);
};
