import type { SourceAttachment, SourceMessage } from '@relay/agent-launch';
import type {
  DiscordAttachment,
  DiscordAuthor,
  DiscordEmbed,
  DiscordMessage,
  DiscordMessageBody,
} from '../interaction/interaction-schema';
import { isDiscordAttachmentUrl } from './attachment-hosts';
import { componentTexts } from './component-text';
import { messageUrl } from './source-container';

const DEFAULT_MIME_TYPE = 'application/octet-stream';
const FORWARDED = 'Preposlaná správa:';

const authorName = ({ global_name: displayName, username }: DiscordAuthor): string => {
  if (displayName === undefined || displayName === null || displayName === '') {
    return username;
  }
  return displayName;
};

const mimeType = (contentType: string | null | undefined): string => {
  const essence = contentType?.split(';')[0]?.trim().toLowerCase() ?? '';
  return essence === '' ? DEFAULT_MIME_TYPE : essence;
};

const toSourceAttachment = (attachment: DiscordAttachment): SourceAttachment => ({
  name: attachment.filename,
  mimeType: mimeType(attachment.content_type),
  sizeBytes: attachment.size,
  url: attachment.url,
});

const joinPresent = (parts: readonly (string | null | undefined)[]): string =>
  parts.filter((part) => part !== undefined && part !== null && part !== '').join('\n');

const embedText = ({ title, description, url, fields }: DiscordEmbed): string =>
  joinPresent([
    title,
    description,
    ...(fields ?? []).map(({ name, value }) => `${name}: ${value}`),
    url,
  ]);

const bodyText = ({ content, embeds, components }: DiscordMessageBody): string =>
  joinPresent([
    content,
    ...componentTexts(components),
    ...embeds.filter(({ type }) => type === 'rich').map(embedText),
  ]);

const snapshots = (message: DiscordMessage): DiscordMessageBody[] =>
  (message.message_snapshots ?? []).map(({ message: body }) => body);

const forwardedText = (body: DiscordMessageBody): string => {
  const text = bodyText(body);
  return text === '' ? '' : `${FORWARDED}\n${text}`;
};

const repliedTo = ({
  referenced_message: referenced,
}: DiscordMessage): SourceMessage['repliedTo'] => {
  if (referenced === undefined || referenced === null) {
    return null;
  }
  return { author: authorName(referenced.author), text: bodyText(referenced) };
};

export const toSourceMessage = (
  guildId: string | null,
  channelId: string,
  message: DiscordMessage,
): SourceMessage => {
  const forwarded = snapshots(message);
  return {
    id: message.id,
    author: authorName(message.author),
    sentAt: new Date(message.timestamp).toISOString(),
    text: joinPresent([bodyText(message), ...forwarded.map(forwardedText)]),
    url: messageUrl(guildId, channelId, message.id),
    repliedTo: repliedTo(message),
    attachments: [message, ...forwarded]
      .flatMap(({ attachments }) => attachments)
      .filter(({ url }) => isDiscordAttachmentUrl(url))
      .map(toSourceAttachment),
  };
};
