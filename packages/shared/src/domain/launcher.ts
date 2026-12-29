import { z } from 'zod';
import { AddressSchema } from './address';
import { ChatConnectionSchema, ChatConversationSchema, ChatMessageSchema } from './chat';
import { ChatHttpUrlSchema } from './chat/chat-connection';
import { AccountIdSchema, MessageIdSchema, ThreadIdSchema } from './ids';
import { AttachmentMetaSchema } from './message';
import { IsoDateTimeSchema } from './primitives';

export const MAX_LAUNCHER_MESSAGES = 1000;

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

export const LaunchActionSchema = z.enum(['check', 'propose', 'fix']);
export type LaunchAction = z.infer<typeof LaunchActionSchema>;

export const LaunchMachineOptionSchema = z.object({
  environmentId: z.string(),
  label: z.string(),
  status: z.enum(['online', 'offline', 'expired']),
  isLocal: z.boolean(),
});
export type LaunchMachineOption = z.infer<typeof LaunchMachineOptionSchema>;

export const LaunchProjectOptionSchema = z.object({
  environmentId: z.string(),
  projectId: z.string(),
  title: z.string(),
  repositoryKey: z.string().nullable(),
  updatedAt: z.string().nullable(),
});
export type LaunchProjectOption = z.infer<typeof LaunchProjectOptionSchema>;

export const LaunchAgentOptionSchema = z.object({
  instanceId: z.string(),
  model: z.string(),
  label: z.string(),
});
export type LaunchAgentOption = z.infer<typeof LaunchAgentOptionSchema>;

const LaunchTargetIdSchema = z.string().min(1).max(512);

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

const LauncherThreadUrlSchema = z.url({ protocol: /^https$/ });

export const LauncherOutcomeSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('started'),
    environmentId: z.string(),
    threadId: z.string(),
    url: LauncherThreadUrlSchema,
    isEarlier: z.boolean().optional(),
  }),
  LauncherFailureSchema.extend({ status: z.literal('failed') }),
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

export const LauncherSourceSchema = z.discriminatedUnion('kind', [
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

export const LaunchMachineCertaintySchema = z.enum(['verified', 'stale', 'incomplete']);
export type LaunchMachineCertainty = z.infer<typeof LaunchMachineCertaintySchema>;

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
  LauncherMachineListSchema.extend({ preferred: LauncherChoiceSchema.nullable() }),
  LauncherFailureSchema.extend({ status: z.literal('failed') }),
]);
export type LauncherOptions = z.infer<typeof LauncherOptionsSchema>;

export const LauncherCatalogSchema = z.object({
  environmentId: z.string(),
  projects: z.array(LaunchProjectOptionSchema).nullable(),
  agents: z.array(LaunchAgentOptionSchema).nullable(),
  actions: z.array(LaunchActionSchema).nullable(),
  failure: LauncherFailureSchema.nullable(),
});
export type LauncherCatalog = z.infer<typeof LauncherCatalogSchema>;

export const LauncherLaunchInputSchema = z.object({
  draftId: LauncherDraftIdSchema,
  choice: LauncherChoiceSchema,
  remember: z.boolean(),
  repeat: z.boolean(),
});
export type LauncherLaunchInput = z.infer<typeof LauncherLaunchInputSchema>;

export const LauncherLaunchResultSchema = z.object({
  outcome: LauncherOutcomeSchema,
  choiceSaved: z.boolean(),
});
export type LauncherLaunchResult = z.infer<typeof LauncherLaunchResultSchema>;

export const LauncherEarlierSchema = z.object({
  started: z.object({ url: LauncherThreadUrlSchema, choiceSaved: z.boolean() }).nullable(),
  unsettled: LauncherFailureSchema.nullable(),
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
