import type { SourceAttachment, SourceMessage } from '@relay/agent-launch';
import { htmlBodyToText } from '@relay/mail-core';
import type {
  Address,
  AttachmentMeta,
  LauncherMailMessage,
  LauncherMailSource,
} from '@relay/shared/domain';
import type { LaunchSource } from './launch-source';

const INCOMPLETE = '\n[načítaná je iba ukážka správy]';

const isFilled = (text: string | null): text is string => text !== null && text.trim() !== '';

const authorOf = (from: Address | null): string => {
  if (from === null) {
    return 'Neznámy odosielateľ';
  }
  return isFilled(from.name) ? `${from.name} <${from.email}>` : from.email;
};

const bodyOf = ({ textBody, htmlBody, snippet }: LauncherMailMessage): string => {
  if (isFilled(textBody)) {
    return textBody.replace(/\r\n/g, '\n').trim();
  }
  const fromHtml = isFilled(htmlBody) ? htmlBodyToText(htmlBody) : '';
  return isFilled(fromHtml) ? fromHtml : snippet;
};

const toAttachment = (attachment: AttachmentMeta): SourceAttachment => ({
  name: attachment.filename ?? 'priloha',
  mimeType: attachment.contentType,
  sizeBytes: attachment.size,
  url: attachment.id,
});

const embeddedLast = (left: AttachmentMeta, right: AttachmentMeta): number =>
  Number(left.inline) - Number(right.inline);

const toSourceMessage = (message: LauncherMailMessage): SourceMessage => ({
  id: message.id,
  author: authorOf(message.from),
  sentAt: message.date,
  text: message.complete ? bodyOf(message) : `${bodyOf(message)}${INCOMPLETE}`,
  url: null,
  repliedTo: null,
  attachments: message.attachments.toSorted(embeddedLast).map(toAttachment),
});

export const mailLaunchSource = (source: LauncherMailSource): LaunchSource => ({
  container: {
    kind: 'mail',
    workspaceId: source.accountId,
    containerId: source.threadId,
    name: isFilled(source.subject) ? source.subject : null,
    url: null,
  },
  preference:
    source.sender === null
      ? null
      : { kind: 'mail', id: source.sender.email.toLowerCase(), label: source.sender.email },
  messages: source.messages.map(toSourceMessage),
});
