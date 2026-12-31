import { z } from 'zod';
import { ChatConnectionIdSchema, ChatExternalIdSchema } from './chat-ids';

export const ChatProviderKindSchema = z.enum(['slack']);
export type ChatProviderKind = z.infer<typeof ChatProviderKindSchema>;

export const ChatConnectionStatusSchema = z.enum(['connecting', 'ok', 'error']);
export type ChatConnectionStatus = z.infer<typeof ChatConnectionStatusSchema>;

export const ChatHttpUrlSchema = z.url({ protocol: /^https?$/ }).max(8192);

export const ChatConnectionSchema = z.object({
  id: ChatConnectionIdSchema,
  provider: ChatProviderKindSchema,
  workspaceName: z.string().max(255),
  workspaceUrl: ChatHttpUrlSchema,
  workspaceIconUrl: ChatHttpUrlSchema.nullable(),
  selfMemberId: ChatExternalIdSchema,
  selfName: z.string().max(255),
  status: ChatConnectionStatusSchema,
  lastError: z.string().max(1000).nullable(),
  canWrite: z.boolean(),
  agentAccess: z.boolean(),
  showAll: z.boolean(),
  liveInterrupted: z.boolean().optional(),
  liveSilent: z.boolean().optional(),
});
export type ChatConnection = z.infer<typeof ChatConnectionSchema>;

export const ChatCredentialsSchema = z.object({
  provider: z.literal('slack'),
  userToken: z
    .string()
    .trim()
    .max(1024)
    .regex(/^xoxp-[A-Za-z0-9-]+$/, 'Používateľský token musí začínať na xoxp-'),
  appToken: z
    .string()
    .trim()
    .max(1024)
    .regex(/^xapp-[A-Za-z0-9-]+$/, 'Token aplikácie musí začínať na xapp-'),
});
export type ChatCredentials = z.infer<typeof ChatCredentialsSchema>;

export const ConnectChatInputSchema = ChatCredentialsSchema.extend({
  expectedConnectionId: ChatConnectionIdSchema.optional(),
});
export type ConnectChatInput = z.infer<typeof ConnectChatInputSchema>;

export const UpdateChatConnectionInputSchema = z.object({
  id: ChatConnectionIdSchema,
  agentAccess: z.boolean().optional(),
  showAll: z.boolean().optional(),
});
export type UpdateChatConnectionInput = z.infer<typeof UpdateChatConnectionInputSchema>;
