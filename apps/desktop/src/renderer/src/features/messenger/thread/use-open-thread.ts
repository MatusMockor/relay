import type { ChatConversationId, ChatTs } from '@relay/shared';
import { useCallback, useEffect, useState } from 'react';
import {
  type ConversationRequest,
  requestConversation,
  useConversationRequest,
} from '../state/conversation-request-store';
import { type MessageTarget, messageTarget } from '../state/message-target';

export interface OpenPlace {
  readonly threadTs: ChatTs | null;
  readonly threadTarget: MessageTarget | null;
  readonly target: MessageTarget | null;
}

const NOTHING: OpenPlace = { threadTs: null, threadTarget: null, target: null };

const placeOf = ({ threadTs, messageTs }: ConversationRequest): OpenPlace => {
  const target = messageTs === null ? null : messageTarget(messageTs);
  return threadTs === null
    ? { threadTs, threadTarget: null, target }
    : { threadTs, threadTarget: target, target: null };
};

export const useOpenThread = (conversationId: ChatConversationId) => {
  const [place, setPlace] = useState<OpenPlace>(NOTHING);
  const request = useConversationRequest(conversationId);
  useEffect(() => {
    if (request === null) {
      return;
    }
    setPlace(placeOf(request));
    requestConversation(null);
  }, [request]);
  const setThread = useCallback((threadTs: ChatTs | null) => {
    setPlace((current) => ({ ...current, threadTs, threadTarget: null }));
  }, []);
  const leaveTarget = useCallback(() => {
    setPlace((current) => ({ ...current, target: null }));
  }, []);
  return { ...place, setThread, leaveTarget };
};
