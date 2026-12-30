import { z } from 'zod';
import { type AgentSourceKind, AgentSourceKindSchema } from './agent-overview';
import { IsoDateTimeSchema } from './primitives';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const HOST_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,251}[A-Za-z0-9])?$/;
const USER_PATTERN = /^[A-Za-z_][A-Za-z0-9._-]{0,31}$/;

const hasPlainParts = (value: string): boolean => {
  if (!URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  return url.username === '' && url.password === '' && !/[?#]/.test(value);
};

const hasNoPath = (value: string): boolean =>
  !URL.canParse(value) || new URL(value).pathname === '/';

const isEncryptedOrLoopback = (value: string): boolean => {
  if (!URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  return url.protocol === 'https:' || LOOPBACK_HOSTS.has(url.hostname);
};

export const AgentLinkBaseUrlSchema = z
  .url({ protocol: /^https?$/ })
  .max(2048)
  .refine(hasPlainParts, 'Adresa nesmie obsahovať meno, heslo, otáznik ani mriežku.');

export const AgentServiceUrlSchema = AgentLinkBaseUrlSchema.refine(
  isEncryptedOrLoopback,
  'Adresa musí začínať na https:// alebo smerovať na tento počítač.',
).transform((value) => value.replace(/\/+$/, ''));

export const AgentServiceOriginSchema = AgentServiceUrlSchema.refine(
  hasNoPath,
  'Zadaj len adresu servera, bez cesty za ňou.',
);

export const SshHostSchema = z.string().regex(HOST_PATTERN, 'SSH server má neplatný názov.');
export const SshUserSchema = z.string().regex(USER_PATTERN, 'SSH používateľ má neplatný názov.');
export const NetworkPortSchema = z.number().int().min(1).max(65_535);

export const SshTargetSchema = z.object({
  host: SshHostSchema,
  user: SshUserSchema.nullable(),
  port: NetworkPortSchema.nullable(),
});
export type SshTarget = z.infer<typeof SshTargetSchema>;

export const T3AgentConfigSchema = z.object({
  mcpUrl: AgentServiceUrlSchema,
  webUrl: AgentLinkBaseUrlSchema,
  machineName: z.string().trim().min(1).max(100).nullable(),
});
export type T3AgentConfig = z.infer<typeof T3AgentConfigSchema>;

export const HermesAgentConfigSchema = z.object({
  baseUrl: AgentServiceUrlSchema,
  signInProvider: z
    .string()
    .regex(/^[A-Za-z0-9._-]{1,64}$/, 'Poskytovateľ prihlásenia má neplatný názov.'),
});
export type HermesAgentConfig = z.infer<typeof HermesAgentConfigSchema>;

export const PaperclipConnectionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('direct'), baseUrl: AgentServiceOriginSchema }),
  z.object({ kind: z.literal('ssh'), target: SshTargetSchema, servicePort: NetworkPortSchema }),
]);
export type PaperclipConnection = z.infer<typeof PaperclipConnectionSchema>;

export const PaperclipAgentConfigSchema = z.object({
  connection: PaperclipConnectionSchema,
  webUrl: AgentLinkBaseUrlSchema.nullable(),
});
export type PaperclipAgentConfig = z.infer<typeof PaperclipAgentConfigSchema>;

export const AgentOverviewConfigSchema = z.object({
  t3: T3AgentConfigSchema.nullable(),
  hermes: HermesAgentConfigSchema.nullable(),
  paperclip: PaperclipAgentConfigSchema.nullable(),
});
export type AgentOverviewConfig = z.infer<typeof AgentOverviewConfigSchema>;

export const EMPTY_AGENT_OVERVIEW_CONFIG: AgentOverviewConfig = {
  t3: null,
  hermes: null,
  paperclip: null,
};

export const AgentConfigChangeSchema = z.discriminatedUnion('source', [
  z.object({ source: z.literal('t3'), config: T3AgentConfigSchema.nullable() }),
  z.object({ source: z.literal('hermes'), config: HermesAgentConfigSchema.nullable() }),
  z.object({ source: z.literal('paperclip'), config: PaperclipAgentConfigSchema.nullable() }),
]);
export type AgentConfigChange = z.infer<typeof AgentConfigChangeSchema>;

export const AgentSignInInputSchema = z.discriminatedUnion('source', [
  z.object({ source: z.literal('t3'), pairingCode: z.string().trim().min(1).max(200) }),
  z.object({ source: z.literal('hermes') }),
]);
export type AgentSignInInput = z.infer<typeof AgentSignInInputSchema>;

export const SignInAgentSourceSchema = AgentSourceKindSchema.extract(['t3', 'hermes']);
export type SignInAgentSource = z.infer<typeof SignInAgentSourceSchema>;

export const AgentSignInStatusSchema = z.enum(['signedOut', 'signedIn', 'expired']);
export type AgentSignInStatus = z.infer<typeof AgentSignInStatusSchema>;

export const AgentSignInStateSchema = z.object({
  status: AgentSignInStatusSchema,
  expiresAt: IsoDateTimeSchema.nullable(),
});
export type AgentSignInState = z.infer<typeof AgentSignInStateSchema>;

export const AgentOverviewSetupSchema = z.object({
  config: AgentOverviewConfigSchema,
  signIn: z.object({ t3: AgentSignInStateSchema, hermes: AgentSignInStateSchema }),
});
export type AgentOverviewSetup = z.infer<typeof AgentOverviewSetupSchema>;

export const isAgentSourceConnected = (
  { config, signIn }: AgentOverviewSetup,
  source: AgentSourceKind,
): boolean => {
  if (config[source] === null) {
    return false;
  }
  return source === 'paperclip' || signIn[source].status !== 'signedOut';
};
