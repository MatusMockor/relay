import type { ChatToolBackend } from './chat-tool-backend';
import { CHAT_SOCKET_SCHEMAS, type ChatSocketMethodName } from './chat-socket-protocol';

export function dispatchChatSocketRequest(
  backend: ChatToolBackend,
  method: ChatSocketMethodName,
  params: unknown,
): Promise<unknown> {
  switch (method) {
    case 'chat.listConversations':
      return backend.listConversations(CHAT_SOCKET_SCHEMAS[method].params.parse(params));
    case 'chat.getMessages':
      return backend.getMessages(CHAT_SOCKET_SCHEMAS[method].params.parse(params));
    case 'chat.getThread':
      return backend.getThread(CHAT_SOCKET_SCHEMAS[method].params.parse(params));
    case 'chat.search':
      return backend.search(CHAT_SOCKET_SCHEMAS[method].params.parse(params));
  }
}
