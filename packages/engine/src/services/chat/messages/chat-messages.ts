import type {
  ChatAttentionItem,
  ChatMessage,
  ChatMessagePage,
  ChatMessageRefInput,
  ChatMessagesAround,
  ChatMessagesAroundInput,
  ChatPermalink,
  ChatSearchAnswer,
  ChatThreadInput,
  EditChatMessageInput,
  ListChatMessagesInput,
  MarkChatReadInput,
  MarkChatThreadReadInput,
  ReactToChatMessageInput,
  SearchChatInput,
  SendChatMessageInput,
  SendChatMessageResult,
} from '@relay/shared/domain';
import { parseChatMessageId } from '@relay/shared/domain';
import type { ChatMessageService } from '../../../ports/chat';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatIngest } from '../shared/chat-ingest';
import type { ChatAttentionReader } from './chat-attention-reader';
import type { ChatContextReader } from './chat-context-reader';
import type { ChatMessageEditor } from './chat-message-editor';
import type { ChatPageReader } from './chat-page-reader';
import type { ChatReadMarker } from './chat-read-marker';
import type { ChatSearcher } from './chat-searcher';
import type { ChatSender } from './chat-sender';
import type { ChatThreadReader } from './chat-thread-reader';

export interface ChatMessagesParts {
  readonly gateway: ChatGateway;
  readonly pages: ChatPageReader;
  readonly context: ChatContextReader;
  readonly attention: ChatAttentionReader;
  readonly threads: ChatThreadReader;
  readonly searcher: ChatSearcher;
  readonly sender: ChatSender;
  readonly editor: ChatMessageEditor;
  readonly reads: ChatReadMarker;
  readonly ingest: Pick<ChatIngest, 'readThread'>;
}

export class ChatMessages implements ChatMessageService {
  constructor(private readonly parts: ChatMessagesParts) {}

  list(input: ListChatMessagesInput): Promise<ChatMessagePage> {
    return this.parts.pages.list(input);
  }

  around(input: ChatMessagesAroundInput): Promise<ChatMessagesAround> {
    return this.parts.context.around(input);
  }

  attention(): Promise<ChatAttentionItem[]> {
    return this.parts.attention.attention();
  }

  thread(input: ChatThreadInput): Promise<ChatMessage[]> {
    return this.parts.threads.thread(input);
  }

  search(input: SearchChatInput): Promise<ChatSearchAnswer> {
    return this.parts.searcher.search(input);
  }

  async permalink({ messageId }: ChatMessageRefInput): Promise<ChatPermalink> {
    const { connectionId, externalId, ts } = parseChatMessageId(messageId);
    const url = await this.parts.gateway.call(connectionId, (provider, access) =>
      provider.permalink(access, { externalId, ts }),
    );
    return { url };
  }

  send(input: SendChatMessageInput): Promise<SendChatMessageResult> {
    return this.parts.sender.send(input);
  }

  edit(input: EditChatMessageInput): Promise<ChatMessage> {
    return this.parts.editor.edit(input);
  }

  remove(input: ChatMessageRefInput): Promise<void> {
    return this.parts.editor.remove(input);
  }

  react(input: ReactToChatMessageInput): Promise<ChatMessage> {
    return this.parts.editor.react(input);
  }

  markRead(input: MarkChatReadInput): Promise<void> {
    return this.parts.reads.markRead(input);
  }

  markThreadRead(input: MarkChatThreadReadInput): Promise<void> {
    return this.parts.ingest.readThread(input);
  }
}
