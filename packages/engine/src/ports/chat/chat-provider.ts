import type {
  ChatConversationKind,
  ChatCredentials,
  ChatExternalId,
  ChatFileContent,
  ChatProviderKind,
  ChatTs,
} from '@relay/shared/domain';
import type {
  ChatAccess,
  ChatAccount,
  ChatConnectionEpoch,
  RemoteChatConversation,
  RemoteChatEmoji,
  RemoteChatMember,
  RemoteChatMessage,
  RemoteChatMessagePage,
  RemoteChatSearchPage,
} from '../../model/chat';
import type { ChatLiveListener, ChatLiveSession } from './chat-live';

export interface ChatMessageTarget {
  readonly externalId: ChatExternalId;
  readonly ts: ChatTs;
}

export interface ChatMessageLocation extends ChatMessageTarget {
  readonly threadTs: ChatTs | null;
}

export interface ChatHistoryRequest {
  readonly externalId: ChatExternalId;
  readonly oldest: ChatTs | null;
  readonly latest: ChatTs | null;
  readonly cursor: string | null;
  readonly limit: number;
  readonly awaited?: boolean;
}

export interface ChatRepliesRequest {
  readonly externalId: ChatExternalId;
  readonly threadTs: ChatTs;
  readonly oldest: ChatTs | null;
  readonly cursor: string | null;
  readonly limit: number;
}

export interface ChatSendRequest {
  readonly externalId: ChatExternalId;
  readonly threadTs: ChatTs | null;
  readonly text: string;
  readonly alsoInChannel: boolean;
}

export interface ChatEditRequest extends ChatMessageLocation {
  readonly text: string;
}

export interface ChatReactRequest extends ChatMessageTarget {
  readonly name: string;
  readonly active: boolean;
}

export interface ChatSearchPlace {
  readonly externalId: ChatExternalId;
  readonly kind: ChatConversationKind;
  readonly name: string;
  readonly memberId: ChatExternalId | null;
}

export interface ChatRemoteSearchRequest {
  readonly query: string;
  readonly within: ChatSearchPlace | null;
  readonly limit: number;
}

export interface ChatFileRequest extends ChatMessageTarget {
  readonly fileId: ChatExternalId;
  readonly maxBytes: number;
}

export interface ChatProvider {
  readonly kind: ChatProviderKind;
  verify(credentials: ChatCredentials): Promise<ChatAccount>;
  conversations(access: ChatAccess): Promise<RemoteChatConversation[]>;
  conversation(
    access: ChatAccess,
    externalId: ChatExternalId,
  ): Promise<RemoteChatConversation | null>;
  history(access: ChatAccess, request: ChatHistoryRequest): Promise<RemoteChatMessagePage>;
  replies(access: ChatAccess, request: ChatRepliesRequest): Promise<RemoteChatMessagePage>;
  send(access: ChatAccess, request: ChatSendRequest): Promise<RemoteChatMessage>;
  edit(access: ChatAccess, request: ChatEditRequest): Promise<RemoteChatMessage>;
  remove(access: ChatAccess, target: ChatMessageLocation): Promise<void>;
  react(access: ChatAccess, request: ChatReactRequest): Promise<void>;
  markRead(access: ChatAccess, target: ChatMessageTarget): Promise<void>;
  members(access: ChatAccess): Promise<RemoteChatMember[]>;
  member(access: ChatAccess, memberId: ChatExternalId): Promise<RemoteChatMember | null>;
  customEmoji(access: ChatAccess): Promise<RemoteChatEmoji[]>;
  search(access: ChatAccess, request: ChatRemoteSearchRequest): Promise<RemoteChatSearchPage>;
  permalink(access: ChatAccess, target: ChatMessageTarget): Promise<string>;
  readFile(access: ChatAccess, request: ChatFileRequest): Promise<ChatFileContent>;
  openLive(access: ChatAccess, listener: ChatLiveListener): Promise<ChatLiveSession>;
  release(connection: ChatConnectionEpoch): void;
  halt(): void;
  resume(): void;
}
