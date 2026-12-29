import { z } from 'zod';
import { ChatBroadcastRangeSchema } from './chat-block';
import { type ChatExternalId, ChatExternalIdSchema } from './chat-ids';

export const ChatReferenceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('member'), memberId: ChatExternalIdSchema }),
  z.object({ type: z.literal('conversation'), externalId: ChatExternalIdSchema }),
  z.object({ type: z.literal('broadcast'), range: ChatBroadcastRangeSchema }),
]);
export type ChatReference = z.infer<typeof ChatReferenceSchema>;

interface ChatPlainPart {
  readonly type: 'text';
  readonly text: string;
}

export type ChatTextPart = ChatPlainPart | ChatReference;

export type ChatOutgoingPart = ChatPlainPart | Extract<ChatReference, { type: 'member' }>;

const TOKEN = /<(\\*)(?:([@#])([A-Za-z0-9_-]{1,128})|!(here|channel|everyone))>/g;

export const chatReferenceToken = (reference: ChatReference): string => {
  switch (reference.type) {
    case 'member':
      return `<@${reference.memberId}>`;
    case 'conversation':
      return `<#${reference.externalId}>`;
    case 'broadcast':
      return `<!${reference.range}>`;
  }
};

export const chatMention = (memberId: ChatExternalId): string =>
  chatReferenceToken({ type: 'member', memberId });

export const chatLiteralText = (text: string): string =>
  text.replaceAll(TOKEN, (token) => `<\\${token.slice(1)}`);

const partOf = ([token, escapes = '', sign, id = '', range]: RegExpExecArray): ChatTextPart => {
  if (escapes !== '') {
    return { type: 'text', text: `<${token.slice(2)}` };
  }
  if (sign === '@') {
    return { type: 'member', memberId: id };
  }
  if (sign === '#') {
    return { type: 'conversation', externalId: id };
  }
  return { type: 'broadcast', range: ChatBroadcastRangeSchema.parse(range) };
};

const joinText = <Part extends ChatTextPart>(
  parts: readonly (Part | ChatPlainPart)[],
): (Part | ChatPlainPart)[] =>
  parts.reduce<(Part | ChatPlainPart)[]>((joined, part) => {
    const last = joined.at(-1);
    if (part.type !== 'text' || last?.type !== 'text') {
      return part.type === 'text' && part.text === '' ? joined : [...joined, part];
    }
    return [...joined.slice(0, -1), { type: 'text', text: last.text + part.text }];
  }, []);

export const chatTextParts = (text: string): ChatTextPart[] => {
  const parts: ChatTextPart[] = [];
  let position = 0;
  for (const match of text.matchAll(TOKEN)) {
    parts.push({ type: 'text', text: text.slice(position, match.index) }, partOf(match));
    position = match.index + match[0].length;
  }
  return joinText([...parts, { type: 'text', text: text.slice(position) }]);
};

const memberOrText = (part: ChatTextPart): ChatOutgoingPart =>
  part.type === 'conversation' || part.type === 'broadcast'
    ? { type: 'text', text: chatReferenceToken(part) }
    : part;

export const splitChatOutgoingText = (text: string): ChatOutgoingPart[] =>
  joinText(chatTextParts(text).map(memberOrText));
