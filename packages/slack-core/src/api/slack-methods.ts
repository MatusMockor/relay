import type { z } from 'zod';
import {
  SlackAcceptedSchema,
  SlackAuthSchema,
  SlackConversationInfoSchema,
  SlackConversationPageSchema,
  SlackEmojiListSchema,
  SlackFileInfoSchema,
  SlackMessagePageSchema,
  SlackPermalinkSchema,
  SlackPostedSchema,
  SlackSearchSchema,
  SlackSocketUrlSchema,
  SlackTeamSchema,
  SlackUpdatedSchema,
  SlackUserGroupListSchema,
  SlackUserInfoSchema,
  SlackUserPageSchema,
} from './slack-schemas';

export type SlackTokenKind = 'user' | 'app';
export type SlackRecovery = 'retry' | 'fail' | 'uncertain';

export interface SlackSendPace {
  readonly channelIntervalMs: number;
  readonly workspaceIntervalMs: number;
}

export interface SlackMethodSpec<Schema extends z.ZodType = z.ZodType> {
  readonly token: SlackTokenKind;
  readonly backgroundIntervalMs: number;
  readonly recovery: SlackRecovery;
  readonly pace: SlackSendPace | null;
  readonly schema: Schema;
}

const TIER_2_MS = 3000;
const TIER_3_MS = 1200;
const TIER_4_MS = 600;
const SEND_PACE: SlackSendPace = { channelIntervalMs: 1000, workspaceIntervalMs: 200 };

const spec = <Schema extends z.ZodType>(
  schema: Schema,
  backgroundIntervalMs: number,
  overrides: Partial<Pick<SlackMethodSpec, 'token' | 'recovery' | 'pace'>> = {},
): SlackMethodSpec<Schema> => ({
  token: 'user',
  recovery: 'retry',
  pace: null,
  schema,
  backgroundIntervalMs,
  ...overrides,
});

export const SLACK_METHODS = {
  'apps.connections.open': spec(SlackSocketUrlSchema, TIER_3_MS, {
    token: 'app',
    recovery: 'fail',
  }),
  'auth.test': spec(SlackAuthSchema, TIER_4_MS),
  'chat.delete': spec(SlackAcceptedSchema, TIER_3_MS),
  'chat.getPermalink': spec(SlackPermalinkSchema, TIER_4_MS),
  'chat.postMessage': spec(SlackPostedSchema, TIER_3_MS, {
    recovery: 'uncertain',
    pace: SEND_PACE,
  }),
  'chat.update': spec(SlackUpdatedSchema, TIER_3_MS),
  'conversations.history': spec(SlackMessagePageSchema, TIER_3_MS),
  'conversations.info': spec(SlackConversationInfoSchema, TIER_3_MS),
  'conversations.mark': spec(SlackAcceptedSchema, TIER_3_MS),
  'conversations.replies': spec(SlackMessagePageSchema, TIER_3_MS),
  'emoji.list': spec(SlackEmojiListSchema, TIER_2_MS),
  'files.info': spec(SlackFileInfoSchema, TIER_4_MS),
  'reactions.add': spec(SlackAcceptedSchema, TIER_3_MS),
  'reactions.remove': spec(SlackAcceptedSchema, TIER_2_MS),
  'search.messages': spec(SlackSearchSchema, TIER_2_MS),
  'team.info': spec(SlackTeamSchema, TIER_3_MS),
  'usergroups.list': spec(SlackUserGroupListSchema, TIER_2_MS),
  'users.conversations': spec(SlackConversationPageSchema, TIER_3_MS),
  'users.info': spec(SlackUserInfoSchema, TIER_4_MS),
  'users.list': spec(SlackUserPageSchema, TIER_2_MS),
} as const;

export type SlackMethod = keyof typeof SLACK_METHODS;
export type SlackResult<Method extends SlackMethod> = z.output<
  (typeof SLACK_METHODS)[Method]['schema']
>;

export const isSlackMethod = (method: string): method is SlackMethod =>
  Object.hasOwn(SLACK_METHODS, method);
