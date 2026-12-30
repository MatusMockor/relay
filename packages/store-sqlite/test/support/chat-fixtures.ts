import type {
  ChatConnectionRecord,
  ChatConversationEntry,
  ChatMessageRecord,
  ChatRepositories,
} from '@relay/engine';
import {
  type ChatConnectionId,
  type ChatConversationId,
  type ChatMessageId,
  type ChatTs,
  chatConversationId,
  chatMessageId,
  slackConnectionId,
} from '@relay/shared/domain';
import { createSqliteChatRepositories, type NodeSqliteDatabase } from '../../src';
import { createTestStore } from './test-database';

const BASE_SECONDS = Date.parse('2026-12-01T08:00:00.000Z') / 1000;

export const CONNECTION = slackConnectionId('T1', 'U1');
export const OTHER_CONNECTION = slackConnectionId('T2', 'U1');
export const GENERAL = chatConversationId(CONNECTION, 'C1');
export const RANDOM = chatConversationId(CONNECTION, 'C2');
export const FOREIGN = chatConversationId(OTHER_CONNECTION, 'C1');

export const tsAt = (offset: number): ChatTs => `${String(BASE_SECONDS + offset)}.000100`;

export const sentAtOf = (ts: ChatTs): string =>
  new Date(Number(ts.slice(0, 10)) * 1000).toISOString();

export const messageIdAt = (offset: number, conversationId = GENERAL): ChatMessageId =>
  chatMessageId(conversationId, tsAt(offset));

export const buildConnection = (
  id: ChatConnectionId = CONNECTION,
  overrides: Partial<ChatConnectionRecord> = {},
): ChatConnectionRecord => ({
  id,
  provider: 'slack',
  externalWorkspaceId: 'T1',
  workspaceName: 'Acme',
  workspaceUrl: 'https://acme.slack.com',
  workspaceIconUrl: null,
  selfMemberId: 'U1',
  selfName: 'Alica Nováková',
  status: 'ok',
  lastError: null,
  canWrite: true,
  agentAccess: false,
  showAll: false,
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z',
  ...overrides,
});

export const buildEntry = (
  id: ChatConversationId = GENERAL,
  connectionId: ChatConnectionId = CONNECTION,
  overrides: Partial<ChatConversationEntry> = {},
): ChatConversationEntry => ({
  id,
  connectionId,
  kind: 'channel',
  name: 'general',
  topic: null,
  memberId: null,
  muted: false,
  archived: false,
  ...overrides,
});

export const buildMessage = (
  offset: number,
  overrides: Partial<ChatMessageRecord> = {},
): ChatMessageRecord => {
  const ts = overrides.ts ?? tsAt(offset);
  const conversationId = overrides.conversationId ?? GENERAL;
  return {
    id: chatMessageId(conversationId, ts),
    conversationId,
    ts,
    threadTs: null,
    authorId: 'U2',
    authorName: 'Bob',
    authorAvatarUrl: null,
    sentAt: sentAtOf(ts),
    editedAt: null,
    text: `Správa ${String(offset)}`,
    blocks: [],
    reactions: [],
    files: [],
    replyCount: 0,
    latestReplyAt: null,
    isOwn: false,
    isSystem: false,
    alsoInChannel: false,
    mentionsSelf: false,
    awaitsOwner: false,
    ...overrides,
  };
};

export const storeMessages = (
  chat: ChatRepositories,
  messages: readonly ChatMessageRecord[],
  conversationId = GENERAL,
): Promise<void> =>
  chat.messages.applyBatch({ conversationId, messages, removedIds: [], syncState: null });

export const seedDirectory = async (chat: ChatRepositories): Promise<void> => {
  await chat.connections.save(buildConnection());
  await chat.connections.save(
    buildConnection(OTHER_CONNECTION, {
      externalWorkspaceId: 'T2',
      createdAt: '2026-12-02T08:00:00.000Z',
    }),
  );
  await chat.conversations.upsert(buildEntry());
  await chat.conversations.upsert(buildEntry(RANDOM, CONNECTION, { name: 'random' }));
  await chat.conversations.upsert(buildEntry(FOREIGN, OTHER_CONNECTION));
};

export interface ChatTestStore {
  readonly database: NodeSqliteDatabase;
  readonly chat: ChatRepositories;
}

export const createChatTestStore = async (): Promise<ChatTestStore> => {
  const { database } = createTestStore();
  const chat = createSqliteChatRepositories(database);
  await seedDirectory(chat);
  return { database, chat };
};

export const countRows = (database: NodeSqliteDatabase, table: string): number =>
  database.sqlite.prepare<[], { total: number }>(`select count(*) as total from ${table}`).get()
    ?.total ?? 0;
