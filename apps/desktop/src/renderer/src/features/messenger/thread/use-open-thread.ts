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
  readonly visiting: boolean;
}

const NOTHING: OpenPlace = { threadTs: null, threadTarget: null, target: null, visiting: false };

const placeOf = ({ threadTs, messageTs }: ConversationRequest): OpenPlace => {
  const target = messageTs === null ? null : messageTarget(messageTs);
  return threadTs === null
    ? { threadTs, threadTarget: null, target, visiting: false }
    : { threadTs, threadTarget: target, target: null, visiting: target !== null };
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
    setPlace((current) => ({
      ...current,
      threadTs,
      threadTarget: null,
      visiting: current.visiting && threadTs !== null,
    }));
  }, []);
  const enterChannel = useCallback(() => {
    setPlace((current) => (current.visiting ? { ...current, visiting: false } : current));
  }, []);
  const leaveTarget = useCallback(() => {
    setPlace((current) => ({ ...current, target: null }));
  }, []);
  return { ...place, setThread, leaveTarget, enterChannel };
};
