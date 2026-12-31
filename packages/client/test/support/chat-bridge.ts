import { type ChatClient, describeError } from '@relay/client';
import type { ChatEvent } from '@relay/shared';
import {
  type IpcInvokeChannel,
  ipcInvokeChannels,
  type IpcResult,
  type IpcStreamHandlers,
  type RelayBridge,
} from '@relay/shared/ipc';

type Handler = (input: never) => Promise<unknown>;

const handlersOf = (chat: ChatClient): Readonly<Partial<Record<IpcInvokeChannel, Handler>>> => {
  const ok = async (work: Promise<void>) => {
    await work;
    return { ok: true };
  };
  return {
    'local.chat.connections.list': () => chat.listConnections(),
    'local.chat.connections.connect': (input) => chat.connect(input),
    'local.chat.connections.disconnect': ({ id }: { id: never }) => ok(chat.disconnect(id)),
    'local.chat.connections.update': (input) => chat.updateConnection(input),
    'local.chat.conversations.list': () => chat.listConversations(),
    'local.chat.conversations.setVisible': (input) => chat.setConversationVisible(input),
    'local.chat.members.list': ({ connectionId }: { connectionId: never }) =>
      chat.listMembers(connectionId),
    'local.chat.emoji.list': ({ connectionId }: { connectionId: never }) =>
      chat.listEmoji(connectionId),
    'local.chat.messages.list': (input) => chat.listMessages(input),
    'local.chat.messages.around': (input) => chat.listMessagesAround(input),
    'local.chat.messages.attention': () => chat.listAttention(),
    'local.chat.messages.thread': (input) => chat.getThread(input),
    'local.chat.messages.permalink': ({ messageId }: { messageId: never }) =>
      chat.getPermalink(messageId),
    'local.chat.messages.search': (input) => chat.searchMessages(input),
    'local.chat.messages.send': (input) => chat.sendMessage(input),
    'local.chat.messages.edit': (input) => chat.editMessage(input),
    'local.chat.messages.remove': ({ messageId }: { messageId: never }) =>
      ok(chat.removeMessage(messageId)),
    'local.chat.messages.react': (input) => chat.react(input),
    'local.chat.messages.markRead': (input) => ok(chat.markRead(input)),
    'local.chat.messages.markThreadRead': (input) => ok(chat.markThreadRead(input)),
    'local.chat.files.read': (input) => chat.readFile(input),
  };
};

export interface ChatBridge {
  readonly bridge: RelayBridge;
  readonly streams: Set<IpcStreamHandlers<ChatEvent>>;
}

export const chatBridge = (chat: ChatClient): ChatBridge => {
  const handlers = handlersOf(chat);
  const streams = new Set<IpcStreamHandlers<ChatEvent>>();
  const invoke = async (channel: IpcInvokeChannel, input: unknown): Promise<IpcResult<unknown>> => {
    const parsed = ipcInvokeChannels[channel].input.safeParse(input);
    const handler = handlers[channel];
    if (!parsed.success || handler === undefined) {
      return { ok: false, error: { code: 'validation_failed', message: `Neplatné ${channel}` } };
    }
    try {
      const output = await handler(parsed.data as never);
      return { ok: true, data: ipcInvokeChannels[channel].output.parse(output) };
    } catch (error) {
      return { ok: false, error: { code: 'internal', message: describeError(error) } };
    }
  };
  const bridge: RelayBridge = {
    invoke: (channel, ...args) => invoke(channel, args[0]) as Promise<IpcResult<never>>,
    subscribe: (_channel, streamHandlers, ..._args) => {
      const entry = streamHandlers as IpcStreamHandlers<ChatEvent>;
      streams.add(entry);
      return () => {
        streams.delete(entry);
      };
    },
  };
  return { bridge, streams };
};
