import { useMarkChatThreadRead } from '@relay/client/react';
import type { ChatMessage, ChatTs } from '@relay/shared';
import { useEffect } from 'react';
import { useMessenger } from '../state/messenger-context';
import { READ_DELAY_MS } from './use-read-marker';
import { useWindowActive } from './use-window-active';

export const useThreadReadMarker = (
  threadTs: ChatTs,
  messages: readonly ChatMessage[],
  atEnd: boolean,
): void => {
  const { id: conversationId } = useMessenger().conversation;
  const { mutate } = useMarkChatThreadRead();
  const reading = useWindowActive() && atEnd;
  const ts = messages.at(-1)?.ts ?? null;
  useEffect(() => {
    if (!reading || ts === null) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      mutate({ conversationId, threadTs, ts });
    }, READ_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [conversationId, mutate, reading, threadTs, ts]);
};
