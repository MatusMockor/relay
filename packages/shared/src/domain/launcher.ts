import { z } from 'zod';
import { AddressSchema } from './address';
import { ChatConnectionSchema, ChatConversationSchema, ChatMessageSchema } from './chat';
import { ChatHttpUrlSchema } from './chat/chat-connection';
import { AccountIdSchema, MessageIdSchema, ThreadIdSchema } from './ids';
import { AttachmentMetaSchema } from './message';
import {
  LaunchActionSchema,
  LaunchAgentOptionSchema,
  LaunchMachineCertaintySchema,
  LaunchMachineOptionSchema,
  LaunchProjectOptionSchema,
  LaunchTargetIdSchema,
  LauncherModelReferenceSchema,
} from './launcher-catalog';
import { IsoDateTimeSchema } from './primitives';

export const MAX_LAUNCHER_MESSAGES = 1000;
export const MAX_WANTED_MODELS = 20;
export const MAX_OWN_INSTRUCTION_LENGTH = 50_000;

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const isLauncherServerUrl = (value: string): boolean => {
  if (!URL.canParse(value) || /[?#]/.test(value)) {
    return false;
  }
  const url = new URL(value);
  if (url.username !== '' || url.password !== '') {
    return false;
  }
  return (
    url.protocol === 'https:' || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname))
  );
};

export const LauncherServerUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    isLauncherServerUrl,
    'Zadaj adresu, ktorá začína https:// alebo smeruje na tento počítač.',
  );

export const LauncherPairingCodeSchema = z
  .string()
  .trim()
  .min(1, 'Zadaj párovací kód.')
  .max(200, 'Párovací kód je príliš dlhý.');

export const LauncherChoiceSchema = z.object({
  environmentId: LaunchTargetIdSchema,
  projectId: LaunchTargetIdSchema,
  folderPath: z.string().min(1).max(4096).nullable().default(null),
  instanceId: LaunchTargetIdSchema,
  model: LaunchTargetIdSchema,
  action: LaunchActionSchema,
});
export type LauncherChoice = z.infer<typeof LauncherChoiceSchema>;

export const LauncherFailureReasonSchema = z.enum([
  'sign-in-required',
  'machine-offline',
  'machine-expired',
  'project-missing',
  'folder-missing',
  'folder-required',
  'agent-unavailable',
  'access-denied',
  'uncertain',
  'unavailable',
]);
export type LauncherFailureReason = z.infer<typeof LauncherFailureReasonSchema>;

export const LauncherFailureSchema = z.object({
  reason: LauncherFailureReasonSchema,
  detail: z.string(),
});
export type LauncherFailure = z.infer<typeof LauncherFailureSchema>;

export const LauncherRepeatRiskSchema = z.enum(['none', 'new-sign-in', 'linked-machine']);
export type LauncherRepeatRisk = z.infer<typeof LauncherRepeatRiskSchema>;

const LauncherThreadUrlSchema = z.url({ protocol: /^https$/ });

export const LauncherOutcomeSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('started'),
    environmentId: z.string(),
    threadId: z.string(),
    url: LauncherThreadUrlSchema,
    isEarlier: z.boolean().optional(),
  }),
  LauncherFailureSchema.extend({
    status: z.literal('failed'),
    mayHaveStarted: z.boolean().optional(),
  }),
]);
export type LauncherOutcome = z.infer<typeof LauncherOutcomeSchema>;

export const LauncherMailMessageSchema = z.object({
  id: MessageIdSchema,
  from: AddressSchema.nullable(),
  date: IsoDateTimeSchema,
  snippet: z.string(),
  textBody: z.string().nullable(),
  htmlBody: z.string().nullable(),
  complete: z.boolean(),
  attachments: z.array(AttachmentMetaSchema),
});
export type LauncherMailMessage = z.infer<typeof LauncherMailMessageSchema>;

export const LauncherOwnSourceSchema = z.object({
  kind: z.literal('own'),
  id: z.uuid(),
  text: z
    .string()
    .max(MAX_OWN_INSTRUCTION_LENGTH)
    .refine((text) => text.trim() !== '', 'Napíš zadanie.'),
  writtenAt: IsoDateTimeSchema,
});
export type LauncherOwnSource = z.infer<typeof LauncherOwnSourceSchema>;

export const LauncherSourceSchema = z.discriminatedUnion('kind', [
  LauncherOwnSourceSchema,
  z.object({
    kind: z.literal('slack'),
    connection: ChatConnectionSchema.pick({ id: true, workspaceName: true }),
    conversation: ChatConversationSchema.pick({ id: true, kind: true, name: true }),
    permalink: ChatHttpUrlSchema.nullable(),
    messages: z.array(ChatMessageSchema).min(1).max(MAX_LAUNCHER_MESSAGES),
  }),
  z.object({
    kind: z.literal('mail'),
    accountId: AccountIdSchema,
    threadId: ThreadIdSchema,
    subject: z.string(),
    sender: AddressSchema.nullable(),
    messages: z.array(LauncherMailMessageSchema).min(1).max(MAX_LAUNCHER_MESSAGES),
  }),
]);
export type LauncherSource = z.infer<typeof LauncherSourceSchema>;
export type LauncherSlackSource = Extract<LauncherSource, { readonly kind: 'slack' }>;
export type LauncherMailSource = Extract<LauncherSource, { readonly kind: 'mail' }>;

export const LauncherDraftIdSchema = z.string().min(1).max(128);

export const LauncherDraftSchema = z.object({
  draftId: LauncherDraftIdSchema,
  place: z.string().nullable(),
  rememberFor: z.string().nullable(),
  omittedMessages: z.number().int().nonnegative(),
  messages: z.array(
    z.object({
      id: z.string(),
      author: z.string(),
      sentAt: IsoDateTimeSchema,
      text: z.string(),
      attachments: z.array(z.string()),
    }),
  ),
});
export type LauncherDraft = z.infer<typeof LauncherDraftSchema>;

const LauncherMachineListSchema = z.object({
  status: z.literal('ready'),
  certainty: LaunchMachineCertaintySchema,
  machines: z.array(LaunchMachineOptionSchema),
});

export const LauncherMachinesSchema = z.discriminatedUnion('status', [
  LauncherMachineListSchema,
  LauncherFailureSchema.extend({ status: z.literal('failed') }),
]);
export type LauncherMachines = z.infer<typeof LauncherMachinesSchema>;

export const LauncherOptionsSchema = z.discriminatedUnion('status', [
  LauncherMachineListSchema.extend({
    preferred: LauncherChoiceSchema.nullable(),
    wishes: z.array(LauncherModelReferenceSchema),
  }),
  LauncherFailureSchema.extend({ status: z.literal('failed') }),
]);
export type LauncherOptions = z.infer<typeof LauncherOptionsSchema>;

export const LauncherCatalogSchema = z.object({
  environmentId: z.string(),
  projects: z.array(LaunchProjectOptionSchema).nullable(),
  agents: z.array(LaunchAgentOptionSchema).nullable(),
  actions: z.array(LaunchActionSchema).nullable(),
  canAddProjects: z.boolean(),
  failure: LauncherFailureSchema.nullable(),
});
export type LauncherCatalog = z.infer<typeof LauncherCatalogSchema>;

export const LauncherCatalogInputSchema = z.object({
  environmentId: LaunchTargetIdSchema,
  wanted: z.array(LauncherModelReferenceSchema).max(MAX_WANTED_MODELS),
});
export type LauncherCatalogInput = z.infer<typeof LauncherCatalogInputSchema>;

export const LauncherModelsSchema = z.object({
  agents: z.array(LaunchAgentOptionSchema).nullable(),
  failure: LauncherFailureSchema.nullable(),
});
export type LauncherModels = z.infer<typeof LauncherModelsSchema>;

export const LauncherLaunchInputSchema = z.object({
  draftId: LauncherDraftIdSchema,
  choice: LauncherChoiceSchema,
  remember: z.boolean(),
  repeat: z.boolean(),
});
export type LauncherLaunchInput = z.infer<typeof LauncherLaunchInputSchema>;

export const LauncherContinueInputSchema = z.object({
  draftId: LauncherDraftIdSchema,
  acceptedRisk: LauncherRepeatRiskSchema,
});
export type LauncherContinueInput = z.infer<typeof LauncherContinueInputSchema>;

export const LauncherLaunchResultSchema = z.object({
  outcome: LauncherOutcomeSchema,
  choiceSaved: z.boolean(),
});
export type LauncherLaunchResult = z.infer<typeof LauncherLaunchResultSchema>;

export const LauncherEarlierSchema = z.object({
  started: z.object({ url: LauncherThreadUrlSchema, choiceSaved: z.boolean() }).nullable(),
  unsettled: LauncherFailureSchema.extend({
    repeatRisk: LauncherRepeatRiskSchema.optional(),
  }).nullable(),
});
export type LauncherEarlier = z.infer<typeof LauncherEarlierSchema>;

export const LauncherConnectionSchema = z.object({
  serverUrl: LauncherServerUrlSchema.nullable(),
  state: z.enum(['missing', 'expired', 'expiring', 'active']),
  expiresAt: IsoDateTimeSchema.nullable(),
  allowsEdits: z.boolean(),
});
export type LauncherConnection = z.infer<typeof LauncherConnectionSchema>;

export const LauncherSignInInputSchema = z.object({
  serverUrl: LauncherServerUrlSchema,
  pairingCode: LauncherPairingCodeSchema,
  allowEdits: z.boolean(),
});
export type LauncherSignInInput = z.infer<typeof LauncherSignInInputSchema>;

export const LauncherSignInResultSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('signed-in'), connection: LauncherConnectionSchema }),
  z.object({
    status: z.literal('failed'),
    reason: z.enum(['pairing-rejected', 'unreachable', 'protocol']),
  }),
]);
export type LauncherSignInResult = z.infer<typeof LauncherSignInResultSchema>;

export const LauncherSignOutResultSchema = z.object({
  connection: LauncherConnectionSchema,
  revoked: z.boolean(),
});
export type LauncherSignOutResult = z.infer<typeof LauncherSignOutResultSchema>;
