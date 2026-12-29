import {
  type ChatMessage,
  type ChatTextPart,
  chatTextParts,
  type SendChatMessageInput,
} from '@relay/shared';
import { MailClientError, UserFacingError } from '../data/errors';

const FORMATTING = /[*_~`]/g;
const WHITESPACE = /\s+/g;
const SPECIAL = /[.*+?^${}()|[\]\\]/g;
const REFERENCE = '\uE000';
const REFERENCE_NAME = '[@#].+?';

export const isChatDeliveryUncertain = (error: unknown): boolean => {
  if (error instanceof MailClientError) {
    return error.delivery === 'uncertain' || error.code === 'internal';
  }
  return !(error instanceof UserFacingError);
};

const normalized = (text: string): string =>
  text.replace(FORMATTING, '').replace(WHITESPACE, ' ').trim();

const templateOf = (part: ChatTextPart): string => (part.type === 'text' ? part.text : REFERENCE);

const deliveredText = (text: string): RegExp => {
  const template = normalized(chatTextParts(text).map(templateOf).join(''));
  const pattern = template.replace(SPECIAL, '\\$&').replaceAll(REFERENCE, REFERENCE_NAME);
  return new RegExp(`^${pattern}$`, 'u');
};

const belongsTo = (message: ChatMessage, threadTs: string | null): boolean => {
  const reply = message.threadTs !== null && message.threadTs !== message.ts;
  return threadTs === null ? !reply : reply && message.threadTs === threadTs;
};

export const findDeliveredChatMessage = (
  messages: readonly ChatMessage[],
  input: SendChatMessageInput,
): ChatMessage | null => {
  const expected = deliveredText(input.text);
  const found = messages.find(
    (message) =>
      message.isOwn &&
      belongsTo(message, input.threadTs) &&
      expected.test(normalized(message.text)),
  );
  return found ?? null;
};
