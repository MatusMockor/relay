import {
  type ChatFileContent,
  MAX_CHAT_FILE_BYTES,
  type ReadChatFileInput,
} from '@relay/shared/domain';
import { NotFoundError, ValidationError } from '../../../errors';
import type { ChatFileService } from '../../../ports/chat';
import { CHAT_EXTERNAL_FILE_MESSAGE, CHAT_FILE_TOO_LARGE_MESSAGE } from '../shared/chat-failures';
import type { ChatGateway } from '../shared/chat-gateway';
import type { ChatLookup } from '../shared/chat-lookup';
import type { ChatFileCache } from './chat-file-cache';

export interface ChatFileReaderParts {
  readonly gateway: ChatGateway;
  readonly lookup: ChatLookup;
  readonly cache: ChatFileCache;
}

export class ChatFileReader implements ChatFileService {
  constructor(private readonly parts: ChatFileReaderParts) {}

  async read({ messageId, fileId }: ReadChatFileInput): Promise<ChatFileContent> {
    const { connection, externalId, message, ts } = await this.parts.lookup.message(messageId);
    const file = message.files.find(({ id }) => id === fileId);
    if (file === undefined) {
      throw new NotFoundError('Chat file', fileId);
    }
    if (file.externalUrl !== null) {
      throw new ValidationError(CHAT_EXTERNAL_FILE_MESSAGE);
    }
    if (file.sizeBytes > MAX_CHAT_FILE_BYTES) {
      throw new ValidationError(CHAT_FILE_TOO_LARGE_MESSAGE);
    }
    const key = `${messageId}/${fileId}`;
    const cached = this.parts.cache.get(key);
    if (cached !== null) {
      return cached;
    }
    const content = await this.parts.gateway.fetch(connection.id, (provider, access) =>
      provider.readFile(access, { externalId, ts, fileId, maxBytes: MAX_CHAT_FILE_BYTES }),
    );
    if (content.bytes.byteLength > MAX_CHAT_FILE_BYTES) {
      throw new ValidationError(CHAT_FILE_TOO_LARGE_MESSAGE);
    }
    this.parts.cache.set(key, connection.id, content);
    return content;
  }
}
