import type { ChatInline } from '@relay/shared/domain';
import { z } from 'zod';
import {
  conversationInline,
  emojiInline,
  groupInline,
  linkInline,
  memberInline,
  mergeText,
  PLAIN,
  textInline,
  type TextStyle,
} from './inlines';
import type { SlackLabels } from './slack-labels';

const flag = z.boolean().optional().catch(undefined);

const StyleSchema = z
  .object({ bold: flag, italic: flag, strike: flag, code: flag })
  .nullish()
  .catch(null);

const ElementSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), text: z.string(), style: StyleSchema }),
  z.object({
    type: z.literal('link'),
    url: z.string(),
    text: z.string().nullish(),
    style: StyleSchema,
  }),
  z.object({ type: z.literal('user'), user_id: z.string().min(1) }),
  z.object({ type: z.literal('channel'), channel_id: z.string().min(1) }),
  z.object({ type: z.literal('usergroup'), usergroup_id: z.string().min(1) }),
  z.object({ type: z.literal('broadcast'), range: z.enum(['here', 'channel', 'everyone']) }),
  z.object({
    type: z.literal('emoji'),
    name: z.string().min(1),
    skin_tone: z.number().int().min(2).max(6).nullish().catch(null),
  }),
  z.object({ type: z.literal('color'), value: z.string() }),
]);

const UnknownElementSchema = z.object({
  text: z.string().optional().catch(undefined),
  fallback: z.string().optional().catch(undefined),
  url: z.string().optional().catch(undefined),
});

export type RichTextElement = z.output<typeof ElementSchema>;

export const readElement = (raw: unknown): RichTextElement | null => {
  const parsed = ElementSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

const styleOf = (style: z.output<typeof StyleSchema>): TextStyle => ({
  bold: style?.bold ?? PLAIN.bold,
  italic: style?.italic ?? PLAIN.italic,
  strike: style?.strike ?? PLAIN.strike,
  code: style?.code ?? PLAIN.code,
});

const unknownInline = (raw: unknown): ChatInline => {
  const parsed = UnknownElementSchema.safeParse(raw);
  if (!parsed.success) {
    return textInline('');
  }
  return textInline(parsed.data.text ?? parsed.data.fallback ?? parsed.data.url ?? '');
};

const elementInline = (raw: unknown, labels: SlackLabels): ChatInline => {
  const element = readElement(raw);
  if (element === null) {
    return unknownInline(raw);
  }
  switch (element.type) {
    case 'text':
      return textInline(element.text, styleOf(element.style));
    case 'link':
      return linkInline(element.url, element.text ?? '', styleOf(element.style));
    case 'user':
      return memberInline(element.user_id, null, labels);
    case 'channel':
      return conversationInline(element.channel_id, null, labels);
    case 'usergroup':
      return groupInline(element.usergroup_id, null, labels);
    case 'broadcast':
      return { type: 'broadcast', range: element.range };
    case 'emoji':
      return emojiInline(element.name, element.skin_tone ?? null);
    case 'color':
      return textInline(element.value);
  }
};

export const richTextInlines = (elements: readonly unknown[], labels: SlackLabels): ChatInline[] =>
  mergeText(elements.map((element) => elementInline(element, labels)));
