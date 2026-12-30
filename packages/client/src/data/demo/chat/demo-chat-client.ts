import {
  type ChatConnection,
  type ChatConnectionId,
  type ChatEvent,
  compareChatTs,
  ConnectChatInputSchema,
  type ConnectChatInput,
  isUnreadChatMessage,
  type MarkChatReadInput,
} from '@relay/shared';
import type { ChatClient } from '../../chat/ChatClient';
import { MailClientError } from '../../errors';
import { EventBus } from '../../event-bus';
import { settled } from '../settled';
import { DEMO_ACME } from './demo-chat-acme';
import { demoAttention } from './demo-chat-attention';
import { demoBlocks, demoPlainText } from './demo-chat-blocks';
import { buildDemoWorkspace } from './demo-chat-build';
import {
  appendDemoMessage,
  demoMessagePage,
  demoMessagesAround,
  demoPermalink,
  demoThread,
  removeDemoMessage,
} from './demo-chat-messages';
import { toggleDemoReaction } from './demo-chat-reactions';
import { searchDemoMessages } from './demo-chat-search';
import { DEMO_SEVERKA } from './demo-chat-severka';
import { DemoChatState } from './demo-chat-state';
import type { DemoChatWorkspaceSeed } from './demo-chat-types';

export interface DemoChatClientOptions {
  readonly now?: () => Date;
  readonly connected?: boolean;
  readonly readOnly?: boolean;
  readonly workspaces?: readonly DemoChatWorkspaceSeed[];
  readonly attentionReads?: () => Promise<void>;
  readonly threadReads?: () => Promise<void>;
}

const WORKSPACES: readonly DemoChatWorkspaceSeed[] = [DEMO_ACME, DEMO_SEVERKA];

const PIXEL_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const pixelBytes = (): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(PIXEL_PNG), (char) => char.charCodeAt(0));

const invalid = (message: string) => new MailClientError({ code: 'validation_failed', message });

export const createDemoChatClient = (options: DemoChatClientOptions = {}): ChatClient => {
  const now = options.now ?? (() => new Date());
  const workspaces = options.workspaces ?? WORKSPACES;
  const canWrite = options.readOnly !== true;
  const state = new DemoChatState();
  const bus = new EventBus<ChatEvent>();
  const seed = (workspace: DemoChatWorkspaceSeed): ChatConnection => {
    const built = buildDemoWorkspace(workspace, now(), canWrite);
    state.add(built);
    return built.connection;
  };
  if (options.connected !== false) {
    workspaces.forEach(seed);
  }
  const renewed = (expected: ChatConnectionId): ChatConnection => {
    const connection = state.listConnections().find(({ id }) => id === expected);
    if (connection === undefined) {
      throw invalid('Tokeny patria inému pracovnému priestoru alebo účtu. Nič sa nezmenilo.');
    }
    return connection;
  };
  const added = (): ChatConnection => {
    const known = new Set(state.listConnections().map((connection) => connection.workspaceName));
    const next = workspaces.find((workspace) => !known.has(workspace.name));
    const connection = next === undefined ? state.listConnections()[0] : seed(next);
    if (connection === undefined) {
      throw invalid('Slack token odmietol');
    }
    return connection;
  };
  const connect = (input: ConnectChatInput): ChatConnection => {
    const parsed = ConnectChatInputSchema.safeParse(input);
    if (!parsed.success) {
      throw invalid(parsed.error.issues[0]?.message ?? 'Neplatný token');
    }
    const { expectedConnectionId } = parsed.data;
    const connection = expectedConnectionId === undefined ? added() : renewed(expectedConnectionId);
    bus.emit({ type: 'connection.changed', connectionId: connection.id });
    return connection;
  };
  const markRead = ({ conversationId, ts }: MarkChatReadInput): void => {
    const { lastReadTs } = state.conversation(conversationId);
    if (lastReadTs !== null && compareChatTs(ts, lastReadTs) <= 0) {
      return;
    }
    const unread = state
      .messagesOf(conversationId)
      .filter((message) => isUnreadChatMessage(message, ts));
    state.updateConversation(conversationId, {
      lastReadTs: ts,
      unreadCount: unread.length,
      mentionCount: 0,
    });
    bus.emit({ type: 'conversation.changed', conversationId });
  };
  const changed = (
    conversationId: MarkChatReadInput['conversationId'],
    threadTs: string | null,
  ) => {
    bus.emit({ type: 'messages.changed', conversationId, threadTs });
    bus.emit({ type: 'conversation.changed', conversationId });
  };
  return {
    listConnections: () => settled(() => state.listConnections()),
    connect: (input) => settled(() => connect(input)),
    disconnect: (connectionId) =>
      settled(() => {
        state.remove(connectionId);
        bus.emit({ type: 'connection.changed', connectionId });
      }),
    updateConnection: ({ id, agentAccess, showAll }) =>
      settled(() => {
        const current = state.connection(id);
        const connection = state.updateConnection(id, {
          agentAccess: agentAccess ?? current.agentAccess,
          showAll: showAll ?? current.showAll,
        });
        bus.emit({ type: 'connection.changed', connectionId: id });
        return connection;
      }),
    listConversations: () => settled(() => state.listConversations()),
    setConversationVisible: ({ id, visible }) =>
      settled(() => {
        const conversation = state.updateConversation(id, { visible });
        bus.emit({ type: 'conversation.changed', conversationId: id });
        return conversation;
      }),
    listMembers: (connectionId) => settled(() => state.listMembers(connectionId)),
    listEmoji: (connectionId) => settled(() => state.listEmoji(connectionId)),
    listMessages: (input) => settled(() => demoMessagePage(state, input)),
    listMessagesAround: (input) => settled(() => demoMessagesAround(state, input)),
    listAttention: async () => {
      await options.attentionReads?.();
      return demoAttention(state);
    },
    getThread: async ({ conversationId, threadTs }) => {
      await options.threadReads?.();
      return demoThread(state, conversationId, threadTs);
    },
    getPermalink: (messageId) =>
      settled(() => ({ url: demoPermalink(state, state.message(messageId)) })),
    searchMessages: (input) => settled(() => searchDemoMessages(state, input)),
    readFile: ({ messageId, fileId }) =>
      settled(() => {
        const file = state.message(messageId).files.find((item) => item.id === fileId);
        if (file === undefined) {
          throw new MailClientError({ code: 'not_found', message: 'Súbor neexistuje' });
        }
        return { mimeType: file.mimeType, bytes: pixelBytes() };
      }),
    sendMessage: (input) =>
      settled(() => {
        const message = appendDemoMessage(state, input, now());
        changed(input.conversationId, input.threadTs);
        return { status: 'sent' as const, message };
      }),
    editMessage: ({ messageId, text }) =>
      settled(() => {
        const current = state.message(messageId);
        const { connectionId } = state.conversation(current.conversationId);
        const nameOf = (id: string) => state.nameOf(connectionId, id);
        const message = state.replaceMessage(messageId, {
          text: demoPlainText(text, nameOf),
          blocks: demoBlocks(text, nameOf),
          editedAt: now().toISOString(),
        });
        changed(message.conversationId, message.threadTs);
        return message;
      }),
    removeMessage: (messageId) =>
      settled(() => {
        const message = state.message(messageId);
        removeDemoMessage(state, message);
        changed(message.conversationId, message.threadTs);
      }),
    react: ({ messageId, name, active }) =>
      settled(() => {
        const current = state.message(messageId);
        const { connectionId } = state.conversation(current.conversationId);
        const { selfMemberId } = state.connection(connectionId);
        const reactions = toggleDemoReaction(current, name, active, selfMemberId);
        const message = state.replaceMessage(messageId, { reactions });
        changed(message.conversationId, message.threadTs);
        return message;
      }),
    markRead: (input) =>
      settled(() => {
        markRead(input);
      }),
    markThreadRead: (input) =>
      settled(() => {
        const { conversationId } = input;
        state.readThread(input);
        bus.emit({ type: 'conversation.changed', conversationId });
      }),
    subscribe: (listener) => bus.subscribe(listener),
    dispose: () => {
      bus.clear();
    },
  };
};
