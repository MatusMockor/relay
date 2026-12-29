import { z } from 'zod';
import { ChatHttpUrlSchema } from './chat-connection';
import { ChatExternalIdSchema } from './chat-ids';
import { ChatEmojiNameSchema } from './chat-reaction';

export const ChatLinkUrlSchema = z.url({ protocol: /^(https?|mailto)$/ }).max(8192);

export const ChatBroadcastRangeSchema = z.enum(['here', 'channel', 'everyone']);
export type ChatBroadcastRange = z.infer<typeof ChatBroadcastRangeSchema>;

export const ChatInlineSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('text'),
    text: z.string(),
    bold: z.boolean(),
    italic: z.boolean(),
    strike: z.boolean(),
    code: z.boolean(),
  }),
  z.object({ type: z.literal('link'), url: ChatLinkUrlSchema, text: z.string() }),
  z.object({ type: z.literal('member'), memberId: ChatExternalIdSchema, label: z.string() }),
  z.object({
    type: z.literal('conversation'),
    externalId: ChatExternalIdSchema,
    label: z.string(),
  }),
  z.object({ type: z.literal('group'), label: z.string() }),
  z.object({ type: z.literal('broadcast'), range: ChatBroadcastRangeSchema }),
  z.object({
    type: z.literal('emoji'),
    name: ChatEmojiNameSchema,
    skinTone: z.number().int().min(2).max(6).nullable(),
  }),
]);
export type ChatInline = z.infer<typeof ChatInlineSchema>;

export const ChatBlockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('paragraph'), content: z.array(ChatInlineSchema) }),
  z.object({ type: z.literal('quote'), content: z.array(ChatInlineSchema) }),
  z.object({ type: z.literal('code'), text: z.string() }),
  z.object({
    type: z.literal('list'),
    ordered: z.boolean(),
    indent: z.number().int().nonnegative(),
    items: z.array(z.array(ChatInlineSchema)),
  }),
  z.object({ type: z.literal('image'), url: ChatHttpUrlSchema, alt: z.string() }),
  z.object({ type: z.literal('divider') }),
]);
export type ChatBlock = z.infer<typeof ChatBlockSchema>;
