import { isAbsolute } from 'node:path';
import { z } from 'zod';
import { ConfigurationError } from './configuration-error';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '[::1]', 'localhost']);

export const DEFAULT_T3_MCP_URL = 'http://127.0.0.1:3773/mcp';

const RequiredSchema = z.string({ error: 'chýba hodnota' });

export const SnowflakeSchema = RequiredSchema.regex(
  /^\d{17,20}$/,
  'musí byť ID z Discordu (17 až 20 číslic)',
);

const AbsolutePathSchema = RequiredSchema.refine(isAbsolute, 'musí byť absolútna cesta');

const isSecureOrLoopback = (value: string): boolean => {
  const url = new URL(value);
  return url.protocol === 'https:' || LOOPBACK_HOSTS.has(url.hostname);
};

const hasNoCredentials = (value: string): boolean => {
  const url = new URL(value);
  return url.username === '' && url.password === '';
};

const T3McpUrlSchema = z
  .url({ protocol: /^https?$/, abort: true, error: 'musí byť platná http alebo https adresa' })
  .refine(isSecureOrLoopback, 'musí používať https alebo lokálnu adresu (127.0.0.1)')
  .refine(hasNoCredentials, 'nesmie obsahovať meno ani heslo');

const BridgeEnvSchema = z
  .object({
    DISCORD_APPLICATION_ID: SnowflakeSchema,
    DISCORD_OWNER_ID: SnowflakeSchema,
    DISCORD_BOT_TOKEN: z.string().optional(),
    DISCORD_BOT_TOKEN_FILE: AbsolutePathSchema.optional(),
    T3_MCP_URL: T3McpUrlSchema.default(DEFAULT_T3_MCP_URL),
    AGENT_BRIDGE_DATA_DIR: AbsolutePathSchema,
    AGENT_BRIDGE_STYLE_FILE: AbsolutePathSchema.optional(),
  })
  .refine(
    (env) => (env.DISCORD_BOT_TOKEN === undefined) !== (env.DISCORD_BOT_TOKEN_FILE === undefined),
    {
      path: ['DISCORD_BOT_TOKEN'],
      message: 'nastav buď túto premennú, alebo DISCORD_BOT_TOKEN_FILE (práve jednu)',
      when: () => true,
    },
  );
export type BridgeEnv = z.infer<typeof BridgeEnvSchema>;

export const BRIDGE_ENV_NAMES: ReadonlySet<string> = new Set(Object.keys(BridgeEnvSchema.shape));

const withoutEmptyValues = (raw: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== ''));

export const parseBridgeEnv = (raw: Readonly<Record<string, unknown>>): BridgeEnv => {
  const result = BridgeEnvSchema.safeParse(withoutEmptyValues(raw));
  if (result.success) {
    return result.data;
  }
  const details = result.error.issues.map((issue) => `- ${issue.path.join('.')}: ${issue.message}`);
  throw new ConfigurationError(['Neplatné nastavenie agent-bridge:', ...details].join('\n'));
};
