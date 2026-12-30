import type { ChatEvent, IpcResult, RelayBridge } from '@relay/shared';
import type { ChatClient } from '../data/chat/ChatClient';
import { EventBus } from '../data/event-bus';
import { LocalEventFeed } from './local-event-feed';
import { unwrap } from './unwrap';

const ignore = async (result: Promise<IpcResult<unknown>>): Promise<void> => {
  await unwrap(result);
};

export interface LocalChatClientOptions {
  readonly eventRetryDelaysMs?: readonly number[];
}

export const createLocalChatClient = (
  bridge: RelayBridge,
  options: LocalChatClientOptions = {},
): ChatClient => {
  const bus = new EventBus<ChatEvent>();
  let feed: LocalEventFeed<ChatEvent> | null = null;
  const start = () => {
    if (feed !== null) {
      return;
    }
    feed = new LocalEventFeed<ChatEvent>(
      {
        open: (handlers) => bridge.subscribe('local.chat.events', handlers),
        canReopen: () => bridge.isRunning?.() !== false,
      },
      (event) => {
        bus.emit(event);
      },
      options.eventRetryDelaysMs,
    );
    feed.onReconnected(() => {
      bus.emit({ type: 'reset' });
    });
    feed.start();
  };
  const stop = () => {
    feed?.dispose();
    feed = null;
  };
  return {
    listConnections: () => unwrap(bridge.invoke('local.chat.connections.list')),
    connect: (input) => unwrap(bridge.invoke('local.chat.connections.connect', input)),
    disconnect: (id) => ignore(bridge.invoke('local.chat.connections.disconnect', { id })),
    updateConnection: (input) => unwrap(bridge.invoke('local.chat.connections.update', input)),
    listConversations: () => unwrap(bridge.invoke('local.chat.conversations.list')),
    setConversationVisible: (input) =>
      unwrap(bridge.invoke('local.chat.conversations.setVisible', input)),
    listMembers: (connectionId) =>
      unwrap(bridge.invoke('local.chat.members.list', { connectionId })),
    listEmoji: (connectionId) => unwrap(bridge.invoke('local.chat.emoji.list', { connectionId })),
    listMessages: (input) => unwrap(bridge.invoke('local.chat.messages.list', input)),
    listMessagesAround: (input) => unwrap(bridge.invoke('local.chat.messages.around', input)),
    listAttention: () => unwrap(bridge.invoke('local.chat.messages.attention')),
    getThread: (input) => unwrap(bridge.invoke('local.chat.messages.thread', input)),
    getPermalink: (messageId) =>
      unwrap(bridge.invoke('local.chat.messages.permalink', { messageId })),
    searchMessages: (input) => unwrap(bridge.invoke('local.chat.messages.search', input)),
    readFile: (input) => unwrap(bridge.invoke('local.chat.files.read', input)),
    sendMessage: (input) => unwrap(bridge.invoke('local.chat.messages.send', input)),
    editMessage: (input) => unwrap(bridge.invoke('local.chat.messages.edit', input)),
    removeMessage: (messageId) =>
      ignore(bridge.invoke('local.chat.messages.remove', { messageId })),
    react: (input) => unwrap(bridge.invoke('local.chat.messages.react', input)),
    markRead: (input) => ignore(bridge.invoke('local.chat.messages.markRead', input)),
    markThreadRead: (input) => ignore(bridge.invoke('local.chat.messages.markThreadRead', input)),
    subscribe: (listener) => {
      const unsubscribe = bus.subscribe(listener);
      start();
      return () => {
        unsubscribe();
        if (bus.listenerCount === 0) {
          stop();
        }
      };
    },
    dispose: () => {
      stop();
      bus.clear();
    },
  };
};
