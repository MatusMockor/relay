import { z } from 'zod';
import { defineEndpoint } from '../endpoint';

export const API_VERSION = 1;
export const CHAT_QUOTES_CAPABILITY = 'chatQuotes';
export const CHAT_QUOTE_SOURCES_CAPABILITY = 'chatQuoteSources';
export const SERVER_CAPABILITIES: readonly string[] = [
  CHAT_QUOTES_CAPABILITY,
  CHAT_QUOTE_SOURCES_CAPABILITY,
];

export const HealthResponseSchema = z.object({
  name: z.literal('relay'),
  version: z.string().min(1),
  apiVersion: z.literal(API_VERSION),
  capabilities: z.array(z.string()).optional(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const healthEndpoints = {
  get: defineEndpoint({
    method: 'GET',
    path: '/health',
    auth: 'public',
    response: HealthResponseSchema,
  }),
};
