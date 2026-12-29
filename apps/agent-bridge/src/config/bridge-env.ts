import { isAbsolute } from 'node:path';
import { z } from 'zod';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '[::1]', 'localhost']);

const SnowflakeSchema = z.string().regex(/^\d{17,20}$/, 'must be a Discord id');

const AbsolutePathSchema = z.string().refine(isAbsolute, 'must be an absolute path');

const isSecureOrLoopback = (value: string): boolean => {
  const url = new URL(value);
  return url.protocol === 'https:' || LOOPBACK_HOSTS.has(url.hostname);
};

const T3McpUrlSchema = z
  .url({ protocol: /^https?$/, abort: true })
  .refine(isSecureOrLoopback, 'must use https or a loopback host');

export const BridgeEnvSchema = z
  .object({
    DISCORD_APPLICATION_ID: SnowflakeSchema,
    DISCORD_OWNER_ID: SnowflakeSchema,
    DISCORD_BOT_TOKEN: z.string().min(1).optional(),
    DISCORD_BOT_TOKEN_FILE: AbsolutePathSchema.optional(),
    T3_MCP_URL: T3McpUrlSchema.default('http://127.0.0.1:3773/mcp'),
    AGENT_BRIDGE_DATA_DIR: AbsolutePathSchema,
    AGENT_BRIDGE_STYLE_FILE: AbsolutePathSchema.optional(),
  })
  .refine(
    (env) => (env.DISCORD_BOT_TOKEN === undefined) !== (env.DISCORD_BOT_TOKEN_FILE === undefined),
    { path: ['DISCORD_BOT_TOKEN'], message: 'set either this or DISCORD_BOT_TOKEN_FILE' },
  );
export type BridgeEnv = z.infer<typeof BridgeEnvSchema>;

const withoutEmptyValues = (raw: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== ''));

export const parseBridgeEnv = (raw: Readonly<Record<string, unknown>>): BridgeEnv => {
  const result = BridgeEnvSchema.safeParse(withoutEmptyValues(raw));
  if (result.success) {
    return result.data;
  }
  const details = result.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid agent-bridge environment: ${details}`);
};
