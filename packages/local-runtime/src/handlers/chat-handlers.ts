import type { ChatRuntime } from '../chat/create-chat-runtime';
import { streamChatEvents } from '../chat/chat-event-stream';
import type { IpcInvokeHandlers } from '../ipc/invoke-router';
import type { IpcStreamHandlers } from '../ipc/stream-router';

export type ChatHandlerDeps = Pick<ChatRuntime, 'services' | 'gate' | 'hub'>;

const OK = { ok: true } as const;

export const createChatHandlers = ({ services, gate }: ChatHandlerDeps): IpcInvokeHandlers => {
  const { connections, conversations, messages, members, emoji, files } = services;
  const guarded =
    <Input, Output>(work: (input: Input) => Promise<Output>) =>
    async (input: Input): Promise<Output> => {
      await gate.assertEnabled();
      return work(input);
    };
  const confirmed = <Input>(work: (input: Input) => Promise<void>) =>
    guarded(async (input: Input) => {
      await work(input);
      return OK;
    });
  return {
    'local.chat.connections.list': guarded(() => connections.list()),
    'local.chat.connections.connect': guarded((input) => connections.connect(input)),
    'local.chat.connections.disconnect': confirmed((input) => connections.disconnect(input)),
    'local.chat.connections.update': guarded((input) => connections.update(input)),
    'local.chat.conversations.list': guarded(() => conversations.list()),
    'local.chat.conversations.setVisible': guarded((input) => conversations.setVisible(input)),
    'local.chat.messages.list': guarded((input) => messages.list(input)),
    'local.chat.messages.around': guarded((input) => messages.around(input)),
    'local.chat.messages.attention': guarded(() => messages.attention()),
    'local.chat.messages.thread': guarded((input) => messages.thread(input)),
    'local.chat.messages.send': guarded((input) => messages.send(input)),
    'local.chat.messages.edit': guarded((input) => messages.edit(input)),
    'local.chat.messages.remove': confirmed((input) => messages.remove(input)),
    'local.chat.messages.react': guarded((input) => messages.react(input)),
    'local.chat.messages.markRead': confirmed((input) => messages.markRead(input)),
    'local.chat.messages.markThreadRead': confirmed((input) => messages.markThreadRead(input)),
    'local.chat.messages.permalink': guarded((input) => messages.permalink(input)),
    'local.chat.messages.search': guarded((input) => messages.search(input)),
    'local.chat.members.list': guarded((input) => members.list(input)),
    'local.chat.emoji.list': guarded((input) => emoji.list(input)),
    'local.chat.files.read': guarded((input) => files.read(input)),
  };
};

export const createChatStreamHandlers = ({
  gate,
  hub,
}: Pick<ChatHandlerDeps, 'gate' | 'hub'>): IpcStreamHandlers => ({
  'local.chat.events': async function* (_input, signal) {
    await gate.assertEnabled();
    yield* streamChatEvents(hub, signal);
  },
});
