import type { ChatInline } from '@relay/shared/domain';
import {
  conversationInline,
  emojiInline,
  groupInline,
  linkInline,
  memberInline,
  textInline,
} from './inlines';
import { decodeText } from './slack-entities';
import type { SlackLabels } from './slack-labels';

export type MarkCharacter = '*' | '_' | '~';

export type MrkdwnToken =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'code'; readonly text: string }
  | { readonly kind: 'inline'; readonly inline: ChatInline }
  | {
      readonly kind: 'mark';
      readonly mark: MarkCharacter;
      readonly opens: boolean;
      readonly closes: boolean;
    };

const TOKEN =
  /<([^<>\n]+)>|`([^`\n]+)`|:([\p{L}\p{N}_+'-]{1,100}(?:::skin-tone-[2-6])?):|([*_~])|[^<`:*_~]+|[\s\S]/gu;
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;
const BROADCAST = /^!(here|channel|everyone)$/;

const splitLabel = (body: string): [string, string | null] => {
  const separator = body.indexOf('|');
  if (separator === -1) {
    return [body, null];
  }
  return [body.slice(0, separator), decodeText(body.slice(separator + 1))];
};

export const referenceInline = (body: string, labels: SlackLabels): ChatInline => {
  const [target, label] = splitLabel(body);
  if (/^@[UW]/.test(target)) {
    return memberInline(target.slice(1), label, labels);
  }
  if (/^#[CGD]/.test(target)) {
    return conversationInline(target.slice(1), label, labels);
  }
  if (target.startsWith('!subteam^')) {
    return groupInline(target.slice('!subteam^'.length), label, labels);
  }
  const range = BROADCAST.exec(target)?.[1];
  if (range === 'here' || range === 'channel' || range === 'everyone') {
    return { type: 'broadcast', range };
  }
  if (target.startsWith('!')) {
    return textInline(label ?? decodeText(target.slice(1)));
  }
  return linkInline(decodeText(target), label ?? '');
};

const isWord = (character: string | undefined): boolean =>
  character !== undefined && WORD.test(character);

const isSpace = (character: string | undefined): boolean =>
  character === undefined || SPACE.test(character);

const plainReferences = (code: string): string =>
  code.replaceAll(/<([^<>\n]+)>/g, (_whole, body: string) => {
    const [target, label] = splitLabel(body);
    return label ?? decodeText(target);
  });

export const mrkdwnTokens = (text: string, labels: SlackLabels): MrkdwnToken[] =>
  Array.from(text.matchAll(TOKEN), (match): MrkdwnToken => {
    const [whole, reference, code, emoji, mark] = match;
    const before = text[match.index - 1];
    const after = text[match.index + whole.length];
    if (reference !== undefined) {
      return { kind: 'inline', inline: referenceInline(reference, labels) };
    }
    if (code !== undefined) {
      return { kind: 'code', text: decodeText(plainReferences(code)) };
    }
    if (emoji !== undefined && !isWord(before)) {
      return { kind: 'inline', inline: emojiInline(emoji) };
    }
    if (mark === '*' || mark === '_' || mark === '~') {
      return {
        kind: 'mark',
        mark,
        opens: !isWord(before) && !isSpace(after),
        closes: !isSpace(before) && !isWord(after),
      };
    }
    return { kind: 'text', text: decodeText(whole) };
  });
