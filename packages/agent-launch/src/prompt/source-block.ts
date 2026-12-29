import type { SourceAttachment, SourceContainer, SourceKind, SourceMessage } from '../contract';
import { clip, joinLines, singleLine } from './prompt-text';

export interface SourceBlockInput {
  readonly container: SourceContainer;
  readonly messages: readonly SourceMessage[];
  readonly attachedUrls: readonly string[];
  readonly delimiterId: string;
}

const MAX_SOURCE_LENGTH = 100_000;
const MAX_NAME_LENGTH = 200;
const REMOVED_MARK = '[odstránené]';

export const SOURCE_NAMES: Readonly<Record<SourceKind, string>> = {
  discord: 'Discord',
  slack: 'Slack',
  mail: 'mail',
};

const name = (text: string): string => clip(singleLine(text), MAX_NAME_LENGTH);

const renderAttachment = (
  attachment: SourceAttachment,
  attachedUrls: readonly string[],
): string => {
  const state = attachedUrls.includes(attachment.url)
    ? 'priložené k tomuto vláknu'
    : 'nepodarilo sa priložiť';
  return `- ${name(attachment.name)} (${name(attachment.mimeType)}, ${attachment.sizeBytes} B) - ${state}`;
};

const renderAttachments = (
  message: SourceMessage,
  attachedUrls: readonly string[],
): string | null => {
  if (message.attachments.length === 0) {
    return null;
  }
  const lines = message.attachments.map((attachment) => renderAttachment(attachment, attachedUrls));
  return ['Prílohy:', ...lines].join('\n');
};

const renderReply = ({ repliedTo }: SourceMessage): string | null => {
  if (repliedTo === null) {
    return null;
  }
  return `Odpovedá na správu od ${name(repliedTo.author)}:\n${repliedTo.text}\n`;
};

const renderMessage = (
  message: SourceMessage,
  index: number,
  attachedUrls: readonly string[],
): string =>
  joinLines([
    `[Správa ${index + 1}] ${name(message.author)}, ${message.sentAt}`,
    message.url === null ? null : `Odkaz: ${singleLine(message.url)}`,
    renderAttachments(message, attachedUrls),
    renderReply(message),
    'Text:',
    message.text === '' ? '(bez textu)' : message.text,
  ]);

export const renderSourceBlock = (input: SourceBlockInput): string => {
  const limit = Math.floor(MAX_SOURCE_LENGTH / Math.max(1, input.messages.length));
  const channel = input.container.name === null ? null : `Kanál: ${name(input.container.name)}`;
  const messages = input.messages.map((message, index) =>
    clip(renderMessage(message, index, input.attachedUrls), limit),
  );
  const content = [channel, ...messages].filter((part) => part !== null).join('\n\n');
  return [
    `<<<ZDROJ-${input.delimiterId}`,
    content.replaceAll(input.delimiterId, REMOVED_MARK),
    `ZDROJ-${input.delimiterId}>>>`,
  ].join('\n');
};
