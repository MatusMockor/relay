import { WebSocketManager } from '@discordjs/ws';
import { z } from 'zod';

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['127.0.0.1', '[::1]', 'localhost']);

const isSecureOrLoopback = (value: string): boolean => {
  const url = new URL(value);
  return url.protocol === 'wss:' || LOOPBACK_HOSTS.has(url.hostname);
};

const CountSchema = z.number().int().nonnegative();

export const GatewayInformationSchema = z.object({
  url: z.url({ protocol: /^wss?$/, abort: true }).refine(isSecureOrLoopback),
  shards: z.number().int().positive(),
  session_start_limit: z.object({
    total: CountSchema,
    remaining: CountSchema,
    reset_after: CountSchema,
    max_concurrency: z.number().int().positive(),
  }),
});
export type GatewayInformation = z.infer<typeof GatewayInformationSchema>;

export class ValidatedWebSocketManager extends WebSocketManager {
  override async fetchGatewayInformation(force?: boolean): Promise<GatewayInformation> {
    return GatewayInformationSchema.parse(await super.fetchGatewayInformation(force));
  }
}
