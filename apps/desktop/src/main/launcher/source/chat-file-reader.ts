import type { SourceFile } from '@relay/agent-launch';
import { type ChatFileService, ValidationError } from '@relay/engine';
import {
  type ChatFile,
  type ChatMessageId,
  type ReadChatFileInput,
  ReadChatFileInputSchema,
} from '@relay/shared/domain';
import type { LauncherFileReader } from './launcher-file-reader';

export const chatFileReference = (messageId: ChatMessageId, fileId: ChatFile['id']): string =>
  `${messageId}/${fileId}`;

const parseReference = (reference: string): ReadChatFileInput => {
  const separator = reference.lastIndexOf('/');
  return ReadChatFileInputSchema.parse({
    messageId: reference.slice(0, separator),
    fileId: reference.slice(separator + 1),
  });
};

export class ChatFileReader implements LauncherFileReader {
  constructor(private readonly files: ChatFileService) {}

  async read(reference: string, maxBytes: number): Promise<SourceFile> {
    const { bytes, mimeType } = await this.files.read(parseReference(reference));
    if (bytes.byteLength > maxBytes) {
      throw new ValidationError('The file is larger than allowed');
    }
    return { bytes, contentType: mimeType };
  }
}
