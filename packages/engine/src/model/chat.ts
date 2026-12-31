import type {
  ChatConnection,
  ChatConnectionId,
  ChatConversation,
  ChatConversationId,
  ChatConversationKind,
  ChatConversationLatest,
  ChatCredentials,
  ChatExternalId,
  ChatFile,
  ChatBlock,
  ChatMember,
  ChatMessage,
  ChatTs,
} from '@relay/shared/domain';

export interface ChatConnectionRecord extends ChatConnection {
  readonly externalWorkspaceId: ChatExternalId;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ChatMessageRecord extends ChatMessage {
  readonly mentionsSelf: boolean;
  readonly awaitsOwner: boolean;
}

export interface ChatMessageRecordPage {
  readonly messages: ChatMessageRecord[];
  readonly nextBefore: ChatTs | null;
}

export type ChatConversationEntry = Pick<
  ChatConversation,
  'id' | 'connectionId' | 'kind' | 'name' | 'topic' | 'memberId' | 'muted' | 'archived'
>;

export interface ChatConversationActivity {
  readonly lastReadTs?: ChatTs | null;
  readonly latest?: ChatConversationLatest | null;
  readonly unreadCount?: number;
  readonly mentionCount?: number;
}

export interface ChatUnreadCounts {
  readonly unreadCount: number;
  readonly mentionCount: number;
}

export interface ChatSyncState {
  readonly conversationId: ChatConversationId;
  readonly newestTs: ChatTs | null;
  readonly oldestTs: ChatTs | null;
  readonly historyComplete: boolean;
  readonly syncedAt: string;
}

export interface ChatConnectionEpoch {
  readonly connectionId: ChatConnectionId;
  readonly connectedAt: string;
}

export interface ChatAccess extends ChatConnectionEpoch {
  readonly externalWorkspaceId: ChatExternalId;
  readonly selfMemberId: ChatExternalId;
  readonly credentials: ChatCredentials;
}

export interface ChatAccount {
  readonly connectionId: ChatConnectionId;
  readonly externalWorkspaceId: ChatExternalId;
  readonly workspaceName: string;
  readonly workspaceUrl: string;
  readonly workspaceIconUrl: string | null;
  readonly selfMemberId: ChatExternalId;
  readonly selfName: string;
  readonly canWrite: boolean;
}

export interface RemoteChatConversation {
  readonly externalId: ChatExternalId;
  readonly kind: ChatConversationKind;
  readonly name: string;
  readonly topic: string | null;
  readonly memberId: ChatExternalId | null;
  readonly muted: boolean;
  readonly archived: boolean;
  readonly lastReadTs: ChatTs | null;
}

export type RemoteChatMember = Omit<ChatMember, 'connectionId' | 'isSelf'>;

export interface RemoteChatEmoji {
  readonly name: string;
  readonly url: string;
}

export interface RemoteChatReaction {
  readonly name: string;
  readonly count: number;
  readonly memberIds: ChatExternalId[];
}

export interface RemoteChatMessage {
  readonly externalId: ChatExternalId;
  readonly ts: ChatTs;
  readonly threadTs: ChatTs | null;
  readonly threadIsOwn: boolean;
  readonly threadReadTs: ChatTs | null;
  readonly authorId: ChatExternalId | null;
  readonly authorName: string | null;
  readonly authorAvatarUrl: string | null;
  readonly sentAt: string;
  readonly editedAt: string | null;
  readonly text: string;
  readonly blocks: ChatBlock[];
  readonly reactions: RemoteChatReaction[];
  readonly files: ChatFile[];
  readonly replyCount: number;
  readonly latestReplyAt: string | null;
  readonly isSystem: boolean;
  readonly alsoInChannel: boolean;
  readonly mentionsSelf: boolean;
}

export interface RemoteChatMessagePage {
  readonly messages: RemoteChatMessage[];
  readonly nextCursor: string | null;
  readonly hasMore?: boolean;
  readonly incomplete: boolean;
}

export interface RemoteChatSearchHit {
  readonly externalId: ChatExternalId;
  readonly conversationName: string;
  readonly ts: ChatTs;
  readonly threadTs: ChatTs | null;
  readonly authorId: ChatExternalId | null;
  readonly authorName: string;
  readonly sentAt: string;
  readonly text: string;
  readonly permalink: string | null;
}

export interface RemoteChatSearchPage {
  readonly hits: readonly RemoteChatSearchHit[];
  readonly hasMore: boolean;
}

export type ChatLiveEvent =
  | {
      readonly type: 'message';
      readonly change: 'created' | 'updated';
      readonly message: RemoteChatMessage;
    }
  | {
      readonly type: 'messageRemoved';
      readonly externalId: ChatExternalId;
      readonly ts: ChatTs;
      readonly threadTs: ChatTs | null;
    }
  | {
      readonly type: 'reaction';
      readonly externalId: ChatExternalId;
      readonly ts: ChatTs;
      readonly name: string;
      readonly memberId: ChatExternalId;
      readonly active: boolean;
    }
  | { readonly type: 'conversationsChanged'; readonly externalId: ChatExternalId | null }
  | { readonly type: 'membersChanged'; readonly memberId: ChatExternalId | null }
  | { readonly type: 'emojiChanged' }
  | { readonly type: 'resync' };
