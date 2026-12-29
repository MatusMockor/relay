import type { MailToolBackend } from '../backend/mail-tool-backend';
import { dispatchChatSocketRequest } from '../chat/chat-socket-dispatcher';
import type { ChatToolBackend } from '../chat/chat-tool-backend';
import { SOCKET_SCHEMAS, type SocketRequest } from './socket-protocol';

export interface SocketBackends {
  readonly mail: MailToolBackend;
  readonly chat: ChatToolBackend | null;
}

const requireChat = (chat: ChatToolBackend | null): ChatToolBackend => {
  if (chat === null) {
    throw new Error('Chat tools are not available');
  }
  return chat;
};

export async function dispatchSocketRequest(
  { mail: backend, chat }: SocketBackends,
  request: SocketRequest,
): Promise<unknown> {
  switch (request.method) {
    case 'listFolder':
      return backend.listFolder(SOCKET_SCHEMAS.listFolder.params.parse(request.params));
    case 'getThread':
      return backend.getThread(SOCKET_SCHEMAS.getThread.params.parse(request.params).threadId);
    case 'listTasks':
      return backend.listTasks(SOCKET_SCHEMAS.listTasks.params.parse(request.params));
    case 'createTask':
      return backend.createTask(SOCKET_SCHEMAS.createTask.params.parse(request.params));
    case 'createDraft':
      return backend.createDraft(SOCKET_SCHEMAS.createDraft.params.parse(request.params));
    case 'listEvents':
      return backend.listEvents(SOCKET_SCHEMAS.listEvents.params.parse(request.params));
    case 'getThreadEvents':
      return backend.getThreadEvents(
        SOCKET_SCHEMAS.getThreadEvents.params.parse(request.params).threadId,
      );
    case 'chat.listConversations':
    case 'chat.getMessages':
    case 'chat.getThread':
    case 'chat.search':
      return dispatchChatSocketRequest(requireChat(chat), request.method, request.params);
  }
}
