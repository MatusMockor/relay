import { useChatMessages } from '@relay/client/react';
import type { ChatConversationId, ChatMessageId, ChatTs } from '@relay/shared';
import { useEffect, useRef } from 'react';
import type { MessageTarget } from './message-target';

export type ChatHistory = ReturnType<typeof useChatMessages>;

export interface TargetedHistory {
  readonly history: ChatHistory;
  readonly around: ChatTs | null;
}

interface Decision {
  readonly serial: number;
  readonly around: ChatTs | null;
}

const useAround = (target: MessageTarget | null, newest: ChatHistory): ChatTs | null => {
  const decision = useRef<Decision | null>(null);
  if (target === null) {
    decision.current = null;
    return null;
  }
  if (decision.current?.serial !== target.serial && !newest.isPending) {
    const loaded = newest.messages.some(({ ts }) => ts === target.ts);
    decision.current = { serial: target.serial, around: loaded ? null : target.ts };
  }
  return decision.current?.around ?? null;
};

const ownNewest = ({ messages }: ChatHistory): ChatMessageId | null => {
  const last = messages.at(-1);
  return last?.isOwn === true ? last.id : null;
};

const useReturnAfterSending = (newest: ChatHistory, away: boolean, onReturn: () => void): void => {
  const { isPending } = newest;
  const sent = ownNewest(newest);
  const known = useRef<ChatMessageId | null | undefined>(isPending ? undefined : sent);
  useEffect(() => {
    if (isPending) {
      return;
    }
    const isNew = known.current !== undefined && sent !== null && sent !== known.current;
    known.current = sent;
    if (away && isNew) {
      onReturn();
    }
  }, [isPending, sent, away, onReturn]);
};

export const useTargetedHistory = (
  conversationId: ChatConversationId,
  target: MessageTarget | null,
  onReturn: () => void,
): TargetedHistory => {
  const newest = useChatMessages(conversationId);
  const around = useAround(target, newest);
  const window = useChatMessages(conversationId, around);
  useReturnAfterSending(newest, around !== null, onReturn);
  return { history: window, around };
};
