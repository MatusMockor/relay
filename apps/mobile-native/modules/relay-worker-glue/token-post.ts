import { NativeModules } from 'react-native';
import { z } from 'zod';

const callable = z.custom<(...args: unknown[]) => unknown>((value) => typeof value === 'function');

const TokenPostModuleSchema = z.object({ post: callable });

const TokenPostReplySchema = z.union([
  z.strictObject({ status: z.number().int().min(100).max(599), body: z.string() }),
  z.strictObject({ failure: z.enum(['redirect', 'network', 'timeout', 'too_large']) }),
]);

export type TokenPostReply = z.infer<typeof TokenPostReplySchema>;

export type TokenPost = (url: string, body: string, timeoutMs: number) => Promise<TokenPostReply>;

export const relayTokenPost: TokenPost = async (url, body, timeoutMs) => {
  const module = TokenPostModuleSchema.safeParse(Reflect.get(NativeModules, 'RelayTokenPost'));
  if (!module.success) {
    throw new Error('The RelayTokenPost native module is not linked');
  }
  const reply: unknown = await Reflect.apply(module.data.post, module.data, [url, body, timeoutMs]);
  const parsed = TokenPostReplySchema.safeParse(reply);
  if (!parsed.success) {
    throw new Error('Unexpected RelayTokenPost reply');
  }
  return parsed.data;
};
