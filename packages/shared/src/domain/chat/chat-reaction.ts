import { z } from 'zod';
import { ChatHttpUrlSchema } from './chat-connection';
import { ChatConnectionIdSchema, ChatExternalIdSchema } from './chat-ids';

export const ChatEmojiNameSchema = z.string().regex(/^[^\s:]{1,100}$/);
export const ChatReactionNameSchema = z.string().regex(/^[^\s:]{1,100}(::skin-tone-[2-6])?$/);

export const ChatReactionSchema = z.object({
  name: ChatReactionNameSchema,
  count: z.number().int().nonnegative(),
  mine: z.boolean(),
  memberIds: z.array(ChatExternalIdSchema),
});
export type ChatReaction = z.infer<typeof ChatReactionSchema>;

export const ChatEmojiAliasSchema = z.string().regex(/^alias:[^\s:]{1,100}$/);

export const ChatCustomEmojiSchema = z.object({
  connectionId: ChatConnectionIdSchema,
  name: ChatEmojiNameSchema,
  url: z.union([ChatHttpUrlSchema, ChatEmojiAliasSchema]),
});
export type ChatCustomEmoji = z.infer<typeof ChatCustomEmojiSchema>;
