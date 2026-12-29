import { type ChatTs, compareChatTs } from '@relay/shared/domain';
import type { ChatSyncState } from '../../../model/chat';
import type { Clock } from '../../../ports/clock';
import { retentionCutoffTs } from './chat-retention-window';
import { laterChatTs } from './chat-ts';

export interface ChatCoverage {
  readonly bottom: ChatTs;
  readonly complete: boolean;
}

export const chatCoverageOf = (state: ChatSyncState | null, clock: Clock): ChatCoverage => {
  const cutoffTs = retentionCutoffTs(clock);
  const oldestTs = state?.oldestTs ?? null;
  const pruned = oldestTs !== null && compareChatTs(oldestTs, cutoffTs) < 0;
  return {
    bottom: laterChatTs(oldestTs, cutoffTs) ?? cutoffTs,
    complete: state?.historyComplete === true && !pruned,
  };
};
