import {
  type EditChatMessageInput,
  type MarkChatReadInput,
  type MarkChatThreadReadInput,
  type ChatMessageId,
  parseChatMessageId,
  type ReactToChatMessageInput,
  type SendChatMessageInput,
  type SetChatConversationVisibleInput,
  type UpdateChatConnectionInput,
} from '@relay/shared';
import {
  type QueryClient,
  type QueryKey,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import type { ChatClient } from '../../chat/ChatClient';
import { UserFacingError } from '../../errors';
import {
  markCachedChatRead,
  saveCachedChatConnection,
  saveCachedChatConversation,
} from './chat-cache';
import { useChatClient } from './chat-client-context';
import { chatKeys } from './chat-keys';
import { deliverChatMessage } from './deliver-chat-message';
import { knownChatHistory } from './known-history';

interface ChatMutation<Input, Output> {
  readonly run: (client: ChatClient, input: Input, queryClient: QueryClient) => Promise<Output>;
  readonly stale: (input: Input) => readonly QueryKey[];
  readonly before?: (queryClient: QueryClient, input: Input) => () => void;
  readonly after?: (queryClient: QueryClient, output: Output) => void;
}

const useChatMutation = <Input, Output>(spec: ChatMutation<Input, Output>) => {
  const client = useChatClient();
  const queryClient = useQueryClient();
  return useMutation<Output, Error, Input, (() => void) | undefined>({
    retry: false,
    networkMode: 'always',
    mutationFn: (input) =>
      client === null
        ? Promise.reject(new UserFacingError('Slack je v Relay vypnutý'))
        : spec.run(client, input, queryClient),
    onMutate: (input) => spec.before?.(queryClient, input),
    onError: (_error, _input, undo) => {
      undo?.();
    },
    onSuccess: (output) => {
      spec.after?.(queryClient, output);
    },
    onSettled: async (_output, _error, input) => {
      await Promise.all(
        spec.stale(input).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
};

const messagesOf = (messageId: ChatMessageId): QueryKey =>
  chatKeys.conversationMessages(parseChatMessageId(messageId).conversationId);

export const useSendChatMessage = () =>
  useChatMutation({
    run: (client, input: SendChatMessageInput, queryClient) =>
      deliverChatMessage(client, input, knownChatHistory(queryClient, input)),
    stale: ({ conversationId }) => [
      chatKeys.messageList(conversationId),
      chatKeys.threads(conversationId),
      chatKeys.conversations(),
    ],
  });

export const useEditChatMessage = () =>
  useChatMutation({
    run: (client, input: EditChatMessageInput) => client.editMessage(input),
    stale: ({ messageId }) => [
      messagesOf(messageId),
      chatKeys.conversations(),
      chatKeys.searches(),
    ],
  });

export const useRemoveChatMessage = () =>
  useChatMutation({
    run: (client, messageId: ChatMessageId) => client.removeMessage(messageId),
    stale: (messageId) => [messagesOf(messageId), chatKeys.conversations(), chatKeys.searches()],
  });

export const useReactToChatMessage = () =>
  useChatMutation({
    run: (client, input: ReactToChatMessageInput) => client.react(input),
    stale: ({ messageId }) => [messagesOf(messageId)],
  });

export const useMarkChatRead = () =>
  useChatMutation({
    run: (client, input: MarkChatReadInput) => client.markRead(input),
    stale: () => [chatKeys.conversations()],
    before: markCachedChatRead,
  });

export const useMarkChatThreadRead = () =>
  useChatMutation({
    run: (client, input: MarkChatThreadReadInput) => client.markThreadRead(input),
    stale: () => [chatKeys.attention()],
  });

export const useSetChatConversationVisible = () =>
  useChatMutation({
    run: (client, input: SetChatConversationVisibleInput) => client.setConversationVisible(input),
    stale: () => [chatKeys.conversations(), chatKeys.searches()],
    after: saveCachedChatConversation,
  });

export const useUpdateChatConnection = () =>
  useChatMutation({
    run: (client, input: UpdateChatConnectionInput) => client.updateConnection(input),
    stale: () => [chatKeys.connections(), chatKeys.conversations(), chatKeys.searches()],
    after: saveCachedChatConnection,
  });
