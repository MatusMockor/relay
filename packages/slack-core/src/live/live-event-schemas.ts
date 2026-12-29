import { ChatExternalIdSchema, ChatTsSchema } from '@relay/shared/domain';
import { z } from 'zod';
import { SlackUserSchema } from '../api/slack-schemas';

export const MessageEventSchema = z.object({
  channel: ChatExternalIdSchema,
  subtype: z.string().nullish(),
  hidden: z.boolean().nullish(),
  message: z.unknown(),
  deleted_ts: ChatTsSchema.nullish(),
  previous_message: z
    .object({ ts: ChatTsSchema, thread_ts: z.string().nullish() })
    .nullish()
    .catch(null),
});

export const ReactionEventSchema = z.object({
  user: ChatExternalIdSchema,
  reaction: z.string().min(1),
  item: z.object({
    type: z.literal('message'),
    channel: ChatExternalIdSchema,
    ts: ChatTsSchema,
  }),
});

export const ConversationEventSchema = z.object({
  channel: z.union([
    ChatExternalIdSchema,
    z.object({ id: ChatExternalIdSchema }).transform(({ id }) => id),
  ]),
});

export const MembershipEventSchema = z.object({
  user: ChatExternalIdSchema,
  channel: ChatExternalIdSchema,
});

export const UserEventSchema = z.object({ user: SlackUserSchema });

export const TokensRevokedEventSchema = z.object({
  tokens: z.object({ oauth: z.array(z.string()) }),
});

export type SlackMessageEvent = z.output<typeof MessageEventSchema>;
