import type { LaunchRequest, SourceMessage } from '../contract';
import { clip, safeLink, singleLine } from './text';

const MAX_SOURCE_LENGTH = 90_000;
const MAX_MESSAGES = 40;
const MAX_FIELD_LENGTH = 200;
const MAX_URL_LENGTH = 500;
const MAX_REPLIED_LENGTH = 500;
const MAX_ATTACHMENTS_LENGTH = 500;
const REMOVED = '[odstránené]';
export const CONVERSATION_LINK = 'Odkaz na konverzáciu:';
const CLIPPED = '\n[text je skrátený]';

const headerOf = (message: SourceMessage, position: number): string =>
  [
    `[${position}] ${singleLine(message.author, MAX_FIELD_LENGTH)}, ${singleLine(message.sentAt, MAX_FIELD_LENGTH)}`,
    ...(message.url === null ? [] : [`Odkaz: ${singleLine(message.url, MAX_URL_LENGTH)}`]),
    ...(message.repliedTo === null
      ? []
      : [
          `Odpoveď na správu od ${singleLine(message.repliedTo.author, MAX_FIELD_LENGTH)}: ${singleLine(message.repliedTo.text, MAX_REPLIED_LENGTH)}`,
        ]),
    'Text:',
  ].join('\n');

const attachmentsOf = (message: SourceMessage): string => {
  if (message.attachments.length === 0) {
    return '';
  }
  const names = message.attachments.map(({ name, mimeType }) => `${name} (${mimeType})`);
  return `\nPrílohy: ${singleLine(names.join(', '), MAX_ATTACHMENTS_LENGTH)}`;
};

const messageBlock = (message: SourceMessage, position: number, maxLength: number): string => {
  const header = headerOf(message, position);
  const attachments = attachmentsOf(message);
  const text = clip(message.text, maxLength - header.length - attachments.length, CLIPPED);
  return `\n${header}\n${text}${attachments}`;
};

export const visibleMessages = (messages: readonly SourceMessage[]): SourceMessage[] =>
  messages.slice(-MAX_MESSAGES);

const conversationUrl = ({ container, messages }: LaunchRequest): string | null =>
  safeLink(container.url) ?? safeLink(messages.at(-1)?.url ?? null);

export const buildSourceBlock = (request: LaunchRequest, boundaryId: string): string => {
  const { container, messages } = request;
  const url = conversationUrl(request);
  const shown = visibleMessages(messages);
  const hidden = messages.length - shown.length;
  const maxLength = Math.floor(MAX_SOURCE_LENGTH / Math.max(1, shown.length));
  const content = [
    ...(container.name === null ? [] : [`Miesto: ${singleLine(container.name, MAX_FIELD_LENGTH)}`]),
    ...(url === null ? [] : [`${CONVERSATION_LINK} ${singleLine(url, MAX_URL_LENGTH)}`]),
    ...(hidden === 0 ? [] : [`Starších správ vynechaných pre dĺžku: ${hidden}`]),
    ...shown.map((message, index) => messageBlock(message, index + 1, maxLength)),
  ].join('\n');
  return [
    `<zdrojove-spravy-${boundaryId}>`,
    content.replaceAll(boundaryId, REMOVED),
    `</zdrojove-spravy-${boundaryId}>`,
  ].join('\n');
};
