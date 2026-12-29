import type { SourceAttachment, SourceMessage } from '@relay/agent-launch';
import type { ChatFile, ChatMessage, LauncherSlackSource } from '@relay/shared/domain';
import { chatFileReference } from './chat-file-reader';
import type { LaunchSource } from './launch-source';

const placeOf = ({ conversation }: LauncherSlackSource): string => {
  if (conversation.kind === 'channel' || conversation.kind === 'privateChannel') {
    return `#${conversation.name}`;
  }
  return conversation.name;
};

const toAttachment = (message: ChatMessage, file: ChatFile): SourceAttachment => ({
  name: file.name,
  mimeType: file.mimeType,
  sizeBytes: file.sizeBytes,
  url: chatFileReference(message.id, file.id),
});

const toSourceMessage = (message: ChatMessage): SourceMessage => ({
  id: message.id,
  author: message.authorName,
  sentAt: message.sentAt,
  text: message.text,
  url: null,
  repliedTo: null,
  attachments: message.files.map((file) => toAttachment(message, file)),
});

export const slackLaunchSource = (source: LauncherSlackSource): LaunchSource => {
  const { connection, conversation, messages, permalink } = source;
  const place = placeOf(source);
  const written = messages.filter((message) => !message.isSystem);
  return {
    container: {
      kind: 'slack',
      workspaceId: connection.id,
      containerId: conversation.id,
      name: `${place} (${connection.workspaceName})`,
      url: permalink,
    },
    preference: { kind: 'slack', id: conversation.id, label: place },
    messages: (written.length === 0 ? messages : written).map(toSourceMessage),
  };
};
