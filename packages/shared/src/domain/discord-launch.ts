import { z } from 'zod';
import {
  LauncherConnectionSchema,
  LauncherPairingCodeSchema,
  LauncherServerUrlSchema,
} from './launcher';
import { IsoDateTimeSchema } from './primitives';

const MAX_TOKEN_LENGTH = 500;

export const DiscordUserIdSchema = z
  .string()
  .trim()
  .regex(/^\d{17,20}$/, 'ID používateľa má 17 až 20 číslic.');

export const DiscordBotTokenSchema = z
  .string()
  .trim()
  .max(MAX_TOKEN_LENGTH, 'Token je príliš dlhý.')
  .regex(/^[\x21-\x7e]+$/, 'Vlož token bota bez medzier.');

export const DiscordLaunchServiceStateSchema = z.enum([
  'off',
  'stopping',
  'connecting',
  'running',
  'waiting-limit',
  'sign-in-required',
  'error',
]);
export type DiscordLaunchServiceState = z.infer<typeof DiscordLaunchServiceStateSchema>;

export const DiscordLaunchServiceSchema = z.object({
  state: DiscordLaunchServiceStateSchema,
  waitsUntil: IsoDateTimeSchema.nullable(),
  retryAt: IsoDateTimeSchema.nullable(),
  connectingSince: IsoDateTimeSchema.nullable(),
  lastProblem: z.object({ at: IsoDateTimeSchema, message: z.string() }).nullable(),
});
export type DiscordLaunchService = z.infer<typeof DiscordLaunchServiceSchema>;

export const DiscordLaunchApplicationSchema = z.object({
  id: DiscordUserIdSchema,
  name: z.string(),
  ownerId: DiscordUserIdSchema,
  installUrl: z.url(),
  commandsRegistered: z.boolean(),
});
export type DiscordLaunchApplication = z.infer<typeof DiscordLaunchApplicationSchema>;

export const DiscordLaunchStateSchema = z.object({
  application: DiscordLaunchApplicationSchema.nullable(),
  connection: LauncherConnectionSchema,
  defaultServerUrl: z.string(),
  enabled: z.boolean(),
  service: DiscordLaunchServiceSchema,
  canTakeOver: z.boolean(),
});
export type DiscordLaunchState = z.infer<typeof DiscordLaunchStateSchema>;

export const DiscordLaunchVerifyInputSchema = z.discriminatedUnion('source', [
  z.object({ source: z.literal('token'), token: DiscordBotTokenSchema }),
  z.object({ source: z.literal('saved') }),
  z.object({ source: z.literal('terminal') }),
]);
export type DiscordLaunchVerifyInput = z.infer<typeof DiscordLaunchVerifyInputSchema>;

export const DiscordLaunchOwnerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('user'), id: DiscordUserIdSchema, name: z.string() }),
  z.object({ kind: z.literal('team'), name: z.string() }),
  z.object({ kind: z.literal('unknown') }),
]);
export type DiscordLaunchOwner = z.infer<typeof DiscordLaunchOwnerSchema>;

export const DiscordLaunchConcernSchema = z.object({
  setting: z.enum([
    'user-install',
    'guild-install',
    'public-bot',
    'privileged-intents',
    'interactions-endpoint',
  ]),
  state: z.enum(['wrong', 'unverified']),
});
export type DiscordLaunchConcern = z.infer<typeof DiscordLaunchConcernSchema>;

export const DiscordLaunchFoundSchema = z.object({
  status: z.literal('found'),
  verificationId: z.string().min(1),
  source: z.enum(['token', 'saved', 'terminal']),
  application: z.object({ id: DiscordUserIdSchema, name: z.string() }),
  owner: DiscordLaunchOwnerSchema,
  knownOwnerId: DiscordUserIdSchema.nullable(),
  historyOwnerId: DiscordUserIdSchema.nullable(),
  concerns: z.array(DiscordLaunchConcernSchema),
});
export type DiscordLaunchFound = z.infer<typeof DiscordLaunchFoundSchema>;

export const DiscordLaunchVerificationSchema = z.discriminatedUnion('status', [
  DiscordLaunchFoundSchema,
  z.object({
    status: z.literal('failed'),
    reason: z.enum(['invalid-token', 'unreachable', 'unexpected-response']),
  }),
]);
export type DiscordLaunchVerification = z.infer<typeof DiscordLaunchVerificationSchema>;

export const DiscordLaunchSaveInputSchema = z.object({
  verificationId: z.string().min(1),
  ownerId: DiscordUserIdSchema.nullable(),
  confirmed: z.boolean(),
});
export type DiscordLaunchSaveInput = z.infer<typeof DiscordLaunchSaveInputSchema>;

export const DiscordLaunchChangeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('token') }),
  z.object({
    kind: z.literal('value'),
    name: z.string(),
    before: z.string().nullable(),
    after: z.string(),
  }),
]);
export type DiscordLaunchChange = z.infer<typeof DiscordLaunchChangeSchema>;

export const DiscordLaunchSaveResultSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('saved'), state: DiscordLaunchStateSchema }),
  z.object({
    status: z.literal('confirmation-required'),
    changes: z.array(DiscordLaunchChangeSchema),
  }),
]);
export type DiscordLaunchSaveResult = z.infer<typeof DiscordLaunchSaveResultSchema>;

export const DiscordLaunchRegistrationSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('registered'), commands: z.array(z.string()) }),
  z.object({ status: z.literal('failed'), reason: z.enum(['invalid-token', 'unreachable']) }),
]);
export type DiscordLaunchRegistration = z.infer<typeof DiscordLaunchRegistrationSchema>;

export const DiscordLaunchSignInInputSchema = z.object({
  serverUrl: LauncherServerUrlSchema,
  pairingCode: LauncherPairingCodeSchema,
});
export type DiscordLaunchSignInInput = z.infer<typeof DiscordLaunchSignInInputSchema>;

export const DiscordLaunchCheckSchema = z.object({
  name: z.string(),
  status: z.enum(['ok', 'warning', 'failed']),
  detail: z.string(),
});
export type DiscordLaunchCheck = z.infer<typeof DiscordLaunchCheckSchema>;
