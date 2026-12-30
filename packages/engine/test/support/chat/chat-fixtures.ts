import {
  chatConversationId,
  type ChatConversationId,
  chatMessageId,
  type ChatMessageId,
  type ChatTs,
  type ConnectChatInput,
  slackConnectionId,
} from '@relay/shared/domain';
import type { ChatAccount, RemoteChatConversation, RemoteChatMessage } from '../../../src';

export const CHAT_NOW = '2026-11-15T10:00:00.000Z';
export const CHAT_CONNECTION_ID = slackConnectionId('T1', 'U1');
export const CHAT_CHANNEL_ID = chatConversationId(CHAT_CONNECTION_ID, 'C1');
export const CHAT_DIRECT_ID = chatConversationId(CHAT_CONNECTION_ID, 'D1');

export const CHAT_INPUT: ConnectChatInput = {
  provider: 'slack',
  userToken: 'xoxp-test-1',
  appToken: 'xapp-test-1',
};

export const CHAT_ACCOUNT: ChatAccount = {
  connectionId: CHAT_CONNECTION_ID,
  externalWorkspaceId: 'T1',
  workspaceName: 'Acme',
  workspaceUrl: 'https://acme.slack.test',
  workspaceIconUrl: null,
  selfMemberId: 'U1',
  selfName: 'Alica',
  canWrite: true,
};

export const minutesBefore = (minutes: number, now = CHAT_NOW): Date =>
  new Date(Date.parse(now) - minutes * 60_000);

export const tsOf = (date: Date): ChatTs =>
  `${String(Math.floor(date.getTime() / 1_000))}.${String(date.getTime() % 1_000).padStart(3, '0')}000`;

export const messageIdOf = (conversationId: ChatConversationId, ts: ChatTs): ChatMessageId =>
  chatMessageId(conversationId, ts);

export const remoteConversation = (
  overrides: Partial<RemoteChatConversation> = {},
): RemoteChatConversation => ({
  externalId: 'C1',
  kind: 'channel',
  name: 'vseobecne',
  topic: null,
  memberId: null,
  muted: false,
  archived: false,
  lastReadTs: null,
  ...overrides,
});

export const remoteMessage = (
  sentAt: Date,
  overrides: Partial<RemoteChatMessage> = {},
): RemoteChatMessage => ({
  externalId: 'C1',
  ts: tsOf(sentAt),
  threadTs: null,
  threadIsOwn: false,
  threadReadTs: null,
  authorId: 'U2',
  authorName: null,
  authorAvatarUrl: null,
  sentAt: sentAt.toISOString(),
  editedAt: null,
  text: 'Ahoj',
  blocks: [],
  reactions: [],
  files: [],
  replyCount: 0,
  latestReplyAt: null,
  isSystem: false,
  alsoInChannel: false,
  mentionsSelf: false,
  ...overrides,
});
