import { ComponentType, InteractionType, MessageFlags } from '@discordjs/core';
import { z } from 'zod';
import { PATH_INPUT_ID, PATH_MODAL_ID } from '../view/control-id';

const SnowflakeSchema = z.string().regex(/^\d{1,20}$/);
const UserReferenceSchema = z.object({ id: SnowflakeSchema });

export const InteractionEnvelopeSchema = z
  .object({
    id: SnowflakeSchema,
    token: z.string().min(1),
    type: z.enum(InteractionType),
    application_id: SnowflakeSchema,
    user: UserReferenceSchema.nullish(),
    member: z.object({ user: UserReferenceSchema.nullish() }).nullish(),
    authorizing_integration_owners: z.record(z.string(), z.string()).nullish(),
  })
  .transform((envelope) => ({ ...envelope, receivedAt: performance.now() }));
export type InteractionEnvelope = z.infer<typeof InteractionEnvelopeSchema>;

export const ChannelSchema = z.object({
  id: SnowflakeSchema,
  type: z.number().int(),
  name: z.string().nullish(),
  parent_id: SnowflakeSchema.nullish(),
});
export type DiscordChannel = z.infer<typeof ChannelSchema>;

const AuthorSchema = z.object({ username: z.string(), global_name: z.string().nullish() });
export type DiscordAuthor = z.infer<typeof AuthorSchema>;

const AttachmentSchema = z.object({
  filename: z.string(),
  content_type: z.string().nullish(),
  size: z.number().int().nonnegative(),
  url: z.string(),
});
export type DiscordAttachment = z.infer<typeof AttachmentSchema>;

const EmbedSchema = z.object({
  type: z.string().nullish(),
  title: z.string().nullish(),
  description: z.string().nullish(),
  url: z.string().nullish(),
  fields: z.array(z.object({ name: z.string(), value: z.string() })).nullish(),
});
export type DiscordEmbed = z.infer<typeof EmbedSchema>;

const MessageBodySchema = z.object({
  content: z.string().default(''),
  attachments: z.array(AttachmentSchema).default([]),
  embeds: z.array(EmbedSchema).default([]),
  components: z.array(z.unknown()).default([]),
});
export type DiscordMessageBody = z.infer<typeof MessageBodySchema>;

export const MessageSchema = MessageBodySchema.extend({
  id: SnowflakeSchema,
  timestamp: z.iso.datetime({ offset: true }),
  author: AuthorSchema,
  referenced_message: MessageBodySchema.extend({ author: AuthorSchema }).nullish(),
  message_snapshots: z.array(z.object({ message: MessageBodySchema })).nullish(),
});
export type DiscordMessage = z.infer<typeof MessageSchema>;

export const MessageCommandSchema = z
  .object({
    guild_id: SnowflakeSchema.nullish(),
    channel: ChannelSchema,
    data: z.object({
      name: z.string(),
      target_id: SnowflakeSchema,
      resolved: z.object({ messages: z.record(z.string(), z.unknown()) }),
    }),
  })
  .transform((command, context) => {
    const { target_id: targetId, name, resolved } = command.data;
    const message = MessageSchema.safeParse(resolved.messages[targetId]);
    if (!message.success) {
      context.addIssue({ code: 'custom', message: 'The target message is missing or malformed' });
      return z.NEVER;
    }
    return {
      name,
      guildId: command.guild_id ?? null,
      channel: command.channel,
      message: message.data,
    };
  });
export type MessageCommand = z.infer<typeof MessageCommandSchema>;

const PathInputSchema = z.object({
  type: z.literal(ComponentType.TextInput),
  custom_id: z.literal(PATH_INPUT_ID),
  value: z.string(),
});

const isPrivateMessage = (message: { flags?: number | null | undefined } | null | undefined) =>
  ((message?.flags ?? 0) & MessageFlags.Ephemeral) !== 0;

export const ModalSubmitSchema = z
  .object({
    channel: z.object({ id: SnowflakeSchema }),
    message: z.object({ flags: z.number().int().nullish() }).nullish(),
    data: z.object({
      custom_id: z.string().regex(PATH_MODAL_ID),
      components: z.tuple([
        z.object({ type: z.literal(ComponentType.Label), component: PathInputSchema }),
      ]),
    }),
  })
  .transform(
    ({ channel, data, message }): ComponentClick => ({
      channelId: channel.id,
      isPrivate: isPrivateMessage(message),
      customId: data.custom_id,
      value: data.components[0].component.value,
    }),
  );

export const ComponentClickSchema = z
  .object({
    channel: z.object({ id: SnowflakeSchema }),
    message: z.object({ flags: z.number().int().nullish() }).nullish(),
    data: z.object({
      custom_id: z.string().refine((id) => !PATH_MODAL_ID.test(id)),
      values: z.array(z.string()).default([]),
    }),
  })
  .transform(({ channel, data, message }) => ({
    channelId: channel.id,
    isPrivate: isPrivateMessage(message),
    customId: data.custom_id,
    value: data.values[0] ?? null,
  }));
export type ComponentClick = z.infer<typeof ComponentClickSchema>;
