import type { SourceContainer, SourceMessage } from '@relay/agent-launch';
import { plainText } from '../text/markdown';

const AUTHOR_LIMIT = 60;
const CHANNEL_LIMIT = 100;
const TEXT_LIMIT = 160;
const VISIBLE_MESSAGES = 3;

const channelLabel = ({ name, workspaceId, containerId }: SourceContainer): string => {
  const label = plainText(name ?? containerId, CHANNEL_LIMIT);
  return workspaceId === null ? label : `\\#${label}`;
};

const messageLine = ({ author, text }: SourceMessage): string => {
  const preview = text === '' ? '(bez textu)' : plainText(text, TEXT_LIMIT);
  return `> **${plainText(author, AUTHOR_LIMIT)}**: ${preview}`;
};

export const sourcePreview = (container: SourceContainer, messages: SourceMessage[]): string => {
  const hidden = messages.length - VISIBLE_MESSAGES;
  const attachments = messages.flatMap((message) => message.attachments).length;
  return [
    `Počet správ: ${messages.length}, kanál **${channelLabel(container)}**`,
    ...messages.slice(-VISIBLE_MESSAGES).map(messageLine),
    ...(hidden > 0 ? [`Staršie správy vo výbere: ${hidden}`] : []),
    ...(attachments > 0 ? [`Prílohy: ${attachments}`] : []),
  ].join('\n');
};
