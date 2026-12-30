import { ChatExternalIdSchema, ChatTsSchema } from '@relay/shared/domain';
import { z } from 'zod';

const text = z.string().nullish();
const flag = z.boolean().nullish();
const optionalText = text.catch(null);
const optionalFlag = flag.catch(null);
const optionalList = z.array(z.unknown()).nullish().catch(null);
const optionalIcons = z.record(z.string(), z.unknown()).nullish().catch(null);

export const SlackEnvelopeSchema = z.object({
  ok: z.boolean(),
  error: text,
  needed: text,
});
export type SlackEnvelope = z.infer<typeof SlackEnvelopeSchema>;

export const SlackPagingSchema = z.object({ next_cursor: text }).nullish();

export const SlackReactionSchema = z.object({
  name: z.string(),
  count: z.number().int().nonnegative().catch(0),
  users: z.array(z.string()).catch([]),
});

export const SlackFileSchema = z.object({
  id: ChatExternalIdSchema,
  name: optionalText,
  title: optionalText,
  mimetype: optionalText,
  size: z.number().nullish().catch(null),
  mode: optionalText,
  is_external: optionalFlag,
  external_url: optionalText,
  url_private: optionalText,
  url_private_download: optionalText,
  permalink: optionalText,
  file_access: optionalText,
});

export const SlackMessageSchema = z.object({
  type: optionalText,
  subtype: optionalText,
  ts: ChatTsSchema,
  user: optionalText,
  username: optionalText,
  bot_id: optionalText,
  bot_profile: z.object({ name: optionalText, icons: optionalIcons }).nullish().catch(null),
  text: optionalText,
  hidden: optionalFlag,
  thread_ts: ChatTsSchema.nullish(),
  parent_user_id: optionalText,
  reply_count: z.number().int().nonnegative().nullish().catch(null),
  latest_reply: optionalText,
  subscribed: optionalFlag,
  last_read: optionalText,
  edited: z.object({ ts: z.string() }).nullish().catch(null),
  blocks: optionalList,
  attachments: optionalList,
  files: optionalList,
  reactions: z.array(SlackReactionSchema).nullish().catch(null),
  icons: optionalIcons,
});

export const SlackConversationSchema = z.object({
  id: ChatExternalIdSchema,
  name: text,
  is_channel: flag,
  is_group: flag,
  is_im: flag,
  is_mpim: flag,
  is_private: flag,
  is_archived: flag,
  is_member: flag,
  is_open: flag,
  is_user_deleted: flag,
  user: text,
  topic: z.object({ value: text }).nullish(),
  last_read: text,
  latest: z.unknown(),
  unread_count: z.number().nullish(),
  unread_count_display: z.number().nullish(),
});

export const SlackUserSchema = z.object({
  id: ChatExternalIdSchema,
  name: text,
  real_name: text,
  deleted: flag,
  is_bot: flag,
  profile: z
    .object({ display_name: text, real_name: text, image_72: text, image_192: text })
    .nullish(),
});

export const SlackUserGroupSchema = z.object({
  id: ChatExternalIdSchema,
  handle: text,
  name: text,
  users: z.array(z.string()).nullish(),
});

export const SlackAuthSchema = z.object({
  url: z.string(),
  team: z.string(),
  team_id: ChatExternalIdSchema,
  user: z.string(),
  user_id: ChatExternalIdSchema,
});

export const SlackTeamSchema = z.object({
  team: z.object({
    id: z.string(),
    name: z.string(),
    icon: z.object({ image_132: text, image_88: text, image_default: flag }).nullish(),
  }),
});

export const SlackConversationPageSchema = z.object({
  channels: z.array(SlackConversationSchema),
  response_metadata: SlackPagingSchema,
});

export const SlackConversationInfoSchema = z.object({ channel: SlackConversationSchema });

export const SlackMessagePageSchema = z.object({
  messages: z.array(z.unknown()),
  has_more: flag,
  response_metadata: SlackPagingSchema,
});

export const SlackPostedSchema = z.object({
  channel: z.string(),
  ts: ChatTsSchema,
  message: z.unknown(),
});

export const SlackUpdatedSchema = z.object({
  channel: z.string(),
  ts: ChatTsSchema,
});

export const SlackUserPageSchema = z.object({
  members: z.array(SlackUserSchema),
  response_metadata: SlackPagingSchema,
});

export const SlackUserInfoSchema = z.object({ user: SlackUserSchema });

export const SlackEmojiListSchema = z.object({ emoji: z.record(z.string(), z.string()) });

export const SlackUserGroupListSchema = z.object({ usergroups: z.array(SlackUserGroupSchema) });

export const SlackPermalinkSchema = z.object({ permalink: z.string() });

export const SlackFileInfoSchema = z.object({ file: SlackFileSchema });

export const SlackSearchMatchSchema = z.object({
  channel: z.object({ id: ChatExternalIdSchema, name: optionalText }),
  ts: ChatTsSchema,
  user: optionalText,
  username: optionalText,
  text: optionalText,
  blocks: optionalList,
  permalink: optionalText,
});

export const SlackSearchSchema = z.object({
  messages: z.object({
    matches: z.array(z.unknown()),
    paging: z.object({ pages: z.number().int().nonnegative() }).nullish(),
  }),
});

export const SlackSocketUrlSchema = z.object({ url: z.string().min(1) });

export const SlackAcceptedSchema = z.object({});

export type SlackMessage = z.output<typeof SlackMessageSchema>;
export type SlackConversation = z.output<typeof SlackConversationSchema>;
export type SlackUser = z.output<typeof SlackUserSchema>;
export type SlackUserGroup = z.output<typeof SlackUserGroupSchema>;
export type SlackFile = z.output<typeof SlackFileSchema>;
export type SlackReaction = z.output<typeof SlackReactionSchema>;
export type SlackAuth = z.output<typeof SlackAuthSchema>;
