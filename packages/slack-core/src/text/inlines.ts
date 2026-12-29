import {
  ChatEmojiNameSchema,
  ChatExternalIdSchema,
  type ChatInline,
  ChatLinkUrlSchema,
} from '@relay/shared/domain';
import type { SlackLabels } from './slack-labels';

export interface TextStyle {
  readonly bold: boolean;
  readonly italic: boolean;
  readonly strike: boolean;
  readonly code: boolean;
}

export const PLAIN: TextStyle = { bold: false, italic: false, strike: false, code: false };

const EMOJI = /^([^\s:]{1,100})(?:::skin-tone-([2-6]))?$/;

export const textInline = (text: string, style: TextStyle = PLAIN): ChatInline => ({
  type: 'text',
  text,
  bold: style.bold,
  italic: style.italic,
  strike: style.strike,
  code: style.code,
});

export const linkInline = (url: string, label: string, style: TextStyle = PLAIN): ChatInline => {
  const parsed = ChatLinkUrlSchema.safeParse(url);
  const text = label === '' ? url : label;
  return parsed.success ? { type: 'link', url: parsed.data, text } : textInline(text, style);
};

export const memberInline = (id: string, label: string | null, labels: SlackLabels): ChatInline => {
  const name = labels.member(id) ?? label ?? id;
  return ChatExternalIdSchema.safeParse(id).success
    ? { type: 'member', memberId: id, label: name }
    : textInline(`@${name}`);
};

export const conversationInline = (
  id: string,
  label: string | null,
  labels: SlackLabels,
): ChatInline => {
  const name = labels.conversation(id) ?? label ?? id;
  return ChatExternalIdSchema.safeParse(id).success
    ? { type: 'conversation', externalId: id, label: name }
    : textInline(`#${name}`);
};

export const groupInline = (id: string, label: string | null, labels: SlackLabels): ChatInline => ({
  type: 'group',
  label: (labels.group(id) ?? label ?? id).replace(/^@/, ''),
});

export const emojiInline = (name: string, tone: number | null = null): ChatInline => {
  const match = EMOJI.exec(name);
  const base = match?.[1];
  if (base === undefined || !ChatEmojiNameSchema.safeParse(base).success) {
    return textInline(`:${name}:`);
  }
  const skinTone = match?.[2] === undefined ? tone : Number(match[2]);
  return { type: 'emoji', name: base, skinTone };
};

const sameStyle = (
  left: Extract<ChatInline, { type: 'text' }>,
  right: Extract<ChatInline, { type: 'text' }>,
): boolean =>
  left.bold === right.bold &&
  left.italic === right.italic &&
  left.strike === right.strike &&
  left.code === right.code;

export const mergeText = (inlines: readonly ChatInline[]): ChatInline[] => {
  const merged: ChatInline[] = [];
  for (const inline of inlines) {
    const last = merged.at(-1);
    if (inline.type === 'text' && inline.text === '') {
      continue;
    }
    if (inline.type === 'text' && last?.type === 'text' && sameStyle(last, inline)) {
      merged[merged.length - 1] = { ...last, text: last.text + inline.text };
      continue;
    }
    merged.push(inline);
  }
  return merged;
};
