import type { ChatBlock, ChatConversationKind, ChatFile } from '@relay/shared';

export type DemoChatReactionSeed = readonly [name: string, memberIds: readonly string[]];

export interface DemoChatMessageSeed {
  readonly minutesAgo: number;
  readonly author: string | null;
  readonly text: string;
  readonly blocks?: ChatBlock[];
  readonly reactions?: readonly DemoChatReactionSeed[];
  readonly files?: ChatFile[];
  readonly replies?: readonly DemoChatMessageSeed[];
  readonly edited?: boolean;
}

export interface DemoChatConversationSeed {
  readonly externalId: string;
  readonly kind: ChatConversationKind;
  readonly name: string;
  readonly topic?: string;
  readonly memberId?: string;
  readonly muted?: boolean;
  readonly hidden?: boolean;
  readonly unread?: number;
  readonly mentions?: number;
  readonly messages: readonly DemoChatMessageSeed[];
}

export interface DemoChatMemberSeed {
  readonly id: string;
  readonly displayName: string;
  readonly isBot?: boolean;
}

export interface DemoChatWorkspaceSeed {
  readonly teamId: string;
  readonly name: string;
  readonly url: string;
  readonly selfId: string;
  readonly showAll: boolean;
  readonly members: readonly DemoChatMemberSeed[];
  readonly emoji: readonly (readonly [name: string, url: string])[];
  readonly conversations: readonly DemoChatConversationSeed[];
}
