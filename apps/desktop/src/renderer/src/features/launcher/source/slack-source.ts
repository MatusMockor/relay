import { type ChatClient, MailClientError } from '@relay/client';
import type { ChatMessage, ChatMessageId, LauncherSlackSource } from '@relay/shared';
import { threadTsOf } from '../../messenger/thread/thread-target';
import type { LaunchScope } from './launch-scope';

const permalinkOf = async (
  client: ChatClient,
  messageId: ChatMessageId,
): Promise<string | null> => {
  try {
    return (await client.getPermalink(messageId)).url;
  } catch {
    return null;
  }
};

const messagesOf = (
  client: ChatClient,
  message: ChatMessage,
  scope: LaunchScope,
): Promise<readonly ChatMessage[]> =>
  scope === 'message'
    ? Promise.resolve([message])
    : client.getThread({
        conversationId: message.conversationId,
        threadTs: threadTsOf(message),
      });

export const loadSlackSource = async (
  client: ChatClient,
  message: ChatMessage,
  scope: LaunchScope,
): Promise<LauncherSlackSource> => {
  const [connections, conversations, permalink, messages] = await Promise.all([
    client.listConnections(),
    client.listConversations(),
    permalinkOf(client, message.id),
    messagesOf(client, message, scope),
  ]);
  const conversation = conversations.find(({ id }) => id === message.conversationId);
  const connection = connections.find(({ id }) => id === conversation?.connectionId);
  if (conversation === undefined || connection === undefined) {
    throw new MailClientError({
      code: 'not_found',
      message: 'Konverzácia už nie je v Relay dostupná.',
    });
  }
  return {
    kind: 'slack',
    connection: { id: connection.id, workspaceName: connection.workspaceName },
    conversation: { id: conversation.id, kind: conversation.kind, name: conversation.name },
    permalink,
    messages: [...messages],
  };
};
