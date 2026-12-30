import type { ChatConversationEntry } from '@relay/client';
import type { AgentRun, ChatMessage, ThreadSummary } from '@relay/shared';

interface NextItemBase {
  readonly key: string;
  readonly at: string;
}

export interface MessageItem extends NextItemBase {
  readonly kind: 'message';
  readonly message: ChatMessage;
  readonly isMention: boolean;
  readonly entry: ChatConversationEntry;
}

export interface RunItem extends NextItemBase {
  readonly kind: 'run';
  readonly run: AgentRun;
  readonly fromDiscord: boolean;
  readonly outdatedSince: string | null;
}

export interface MailItem extends NextItemBase {
  readonly kind: 'mail';
  readonly thread: ThreadSummary;
}

export type NextItem = MessageItem | RunItem | MailItem;

export type NextSectionId = 'messages' | 'attention' | 'done' | 'mail';

export interface NextSection {
  readonly id: NextSectionId;
  readonly items: readonly NextItem[];
}

export type NextFilter = 'all' | 'todo';
