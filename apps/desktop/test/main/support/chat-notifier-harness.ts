import { EventHub } from '@relay/local-runtime';
import type { ChatConnectionRecord, ChatMessageRecord } from '@relay/engine';
import {
  chatConversationId,
  type ChatConversation,
  type ChatConversationId,
  type ChatEvent,
  chatMessageId,
  type NotificationMode,
  slackConnectionId,
} from '@relay/shared/domain';
import { createSqliteChatRepositories, migrate, openDatabase } from '@relay/store-sqlite';
import { ChatNotificationSource } from '../../../src/main/native/chat-notification-source';
import { NewChatNotifier } from '../../../src/main/native/new-chat-notifier';
import type { MailNotification } from '../../../src/main/native/new-mail-notifier';
import { NotificationPause } from '../../../src/main/native/notification-pause';
import { PausableNotificationPresenter } from '../../../src/main/native/pausable-notification-presenter';
import { ManualTime } from './manual-time';
import { createTestLogger } from './memory-log-sink';

const START = '2026-12-29T08:00:00.000Z';
const START_SECONDS = Date.parse(START) / 1_000;

export const CHAT_CONNECTION = slackConnectionId('T1', 'U1');
export const chatTs = (offset: number): string => `${String(START_SECONDS + offset)}.000100`;

export const setupChatNotifier = async (initialMode: NotificationMode) => {
  const time = new ManualTime(START);
  const database = openDatabase(':memory:');
  migrate(database);
  const chat = createSqliteChatRepositories(database);
  const hub = new EventHub<ChatEvent>();
  const pause = new NotificationPause(time, time);
  const shown: MailNotification[] = [];
  const log = createTestLogger();
  const state = { mode: initialMode, enabled: true };
  const notifier = new NewChatNotifier({
    hub,
    source: new ChatNotificationSource(chat),
    presenter: new PausableNotificationPresenter(
      { show: (notification) => shown.push(notification) },
      pause,
    ),
    enabled: () => Promise.resolve(state.enabled),
    preferences: () => Promise.resolve({ notifications: state.mode }),
    clock: time,
    timers: time,
    logger: log.logger,
    digestIntervalMs: 60_000,
  });
  const connection: ChatConnectionRecord = {
    id: CHAT_CONNECTION,
    provider: 'slack',
    externalWorkspaceId: 'T1',
    workspaceName: 'Acme',
    workspaceUrl: 'https://acme.slack.test',
    workspaceIconUrl: null,
    selfMemberId: 'U1',
    selfName: 'Alica',
    status: 'ok',
    lastError: null,
    canWrite: true,
    agentAccess: false,
    showAll: true,
    createdAt: START,
    updatedAt: START,
  };
  await chat.connections.save(connection);
  notifier.start();

  const addConversation = async (
    externalId: string,
    overrides: Partial<Pick<ChatConversation, 'kind' | 'name' | 'muted' | 'archived'>> = {},
  ): Promise<ChatConversationId> => {
    const id = chatConversationId(CHAT_CONNECTION, externalId);
    await chat.conversations.upsert({
      id,
      connectionId: CHAT_CONNECTION,
      kind: 'direct',
      name: externalId,
      topic: null,
      memberId: null,
      muted: false,
      archived: false,
      ...overrides,
    });
    return id;
  };

  const receive = async (
    conversationId: ChatConversationId,
    offsets: readonly number[],
    overrides: Partial<ChatMessageRecord> = {},
  ): Promise<void> => {
    const messages = offsets.map((offset): ChatMessageRecord => {
      const ts = chatTs(offset);
      return {
        id: chatMessageId(conversationId, ts),
        conversationId,
        ts,
        threadTs: null,
        authorId: 'U2',
        authorName: 'Peter',
        authorAvatarUrl: null,
        sentAt: new Date((START_SECONDS + offset) * 1_000).toISOString(),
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
    });
    await chat.messages.applyBatch({ conversationId, messages, removedIds: [], syncState: null });
    hub.publish({
      type: 'messages.changed',
      conversationId,
      threadTs: overrides.threadTs ?? null,
    });
    await time.advance(0);
  };

  return {
    time,
    chat,
    hub,
    pause,
    shown,
    log,
    state,
    notifier,
    addConversation,
    receive,
    close: () => {
      notifier.stop();
      database.close();
    },
  };
};

export type ChatNotifierSetup = Awaited<ReturnType<typeof setupChatNotifier>>;
