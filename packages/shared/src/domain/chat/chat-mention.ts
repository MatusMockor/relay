import type { ChatExternalId } from './chat-ids';

const MENTION = /<@([A-Za-z0-9_-]{1,128})>/g;

export type ChatOutgoingPart =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'member'; readonly memberId: ChatExternalId };

export const chatMention = (memberId: ChatExternalId): string => `<@${memberId}>`;

const textPart = (text: string): ChatOutgoingPart[] =>
  text === '' ? [] : [{ type: 'text', text }];

export const splitChatOutgoingText = (text: string): ChatOutgoingPart[] => {
  const parts: ChatOutgoingPart[] = [];
  let position = 0;
  for (const match of text.matchAll(MENTION)) {
    const [token, memberId = ''] = match;
    parts.push(...textPart(text.slice(position, match.index)), { type: 'member', memberId });
    position = match.index + token.length;
  }
  return [...parts, ...textPart(text.slice(position))];
};
