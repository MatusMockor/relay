import type { ChatAccess, RemoteChatMessage } from '@relay/engine';
import type { ChatExternalId } from '@relay/shared/domain';
import { type SlackFile, type SlackMessage, SlackMessageSchema } from '../api/slack-schemas';
import type { SlackWebClient } from '../api/slack-web-client';
import type { SlackDirectoryLoader } from '../directory/slack-directory-loader';
import { needsFileInfo, readFiles } from '../files/file-mapper';
import { messageReferences } from '../text/message-references';
import { toRemoteMessage } from './message-mapper';

export const readMessage = (raw: unknown): SlackMessage | null => {
  const parsed = SlackMessageSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

export const readMessages = (raw: readonly unknown[]): SlackMessage[] =>
  raw.flatMap((item) => readMessage(item) ?? []);

export class SlackMessageTranslator {
  constructor(
    private readonly api: SlackWebClient,
    private readonly directories: SlackDirectoryLoader,
  ) {}

  async translate(
    access: ChatAccess,
    externalId: ChatExternalId,
    messages: readonly SlackMessage[],
  ): Promise<RemoteChatMessage[]> {
    const directory = await this.directories.resolve(
      access,
      messages.map(messageReferences),
      messages.map(({ user }) => user ?? ''),
    );
    return await Promise.all(
      messages.map(async (message) =>
        toRemoteMessage({
          externalId,
          message,
          files: await this.files(access, message),
          directory,
        }),
      ),
    );
  }

  private files(access: ChatAccess, message: SlackMessage): Promise<SlackFile[]> {
    return Promise.all(
      readFiles(message.files).map(async (file) => {
        if (!needsFileInfo(file)) {
          return file;
        }
        return await this.api
          .call(access.credentials, 'files.info', { file: file.id })
          .then((reply) => reply.file)
          .catch(() => file);
      }),
    );
  }
}
