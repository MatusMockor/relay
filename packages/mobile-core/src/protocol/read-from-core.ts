import { IpcStreamIdSchema } from '@relay/shared/ipc';
import { z } from 'zod';
import { type FromCore, FromCoreSchema } from './from-core';
import { describeMalformed } from './malformed-message';
import { MessageIdSchema } from './to-core';

const PlatformCallHeadSchema = z.object({ type: z.literal('platform.call'), id: MessageIdSchema });
const ResultHeadSchema = z.object({
  type: z.enum(['invoke.result', 'mobile.result']),
  id: MessageIdSchema,
});
const StreamMessageHeadSchema = z.object({
  type: z.literal('stream.message'),
  message: z.object({ streamId: IpcStreamIdSchema }),
});

const FROM_CORE_TYPES: ReadonlySet<string> = new Set(
  FromCoreSchema.options.map((option) => option.shape.type.value),
);

export type FromCoreReading =
  | { readonly kind: 'message'; readonly message: FromCore }
  | { readonly kind: 'malformed-call'; readonly id: number }
  | { readonly kind: 'malformed-result'; readonly id: number }
  | { readonly kind: 'malformed-stream'; readonly streamId: string }
  | { readonly kind: 'malformed'; readonly line: string };

export type MalformedFromCore = Exclude<FromCoreReading, { kind: 'message' }>;

export const readFromCore = (raw: unknown): FromCoreReading => {
  const parsed = FromCoreSchema.safeParse(raw);
  if (parsed.success) {
    return { kind: 'message', message: parsed.data };
  }
  const call = PlatformCallHeadSchema.safeParse(raw);
  if (call.success) {
    return { kind: 'malformed-call', id: call.data.id };
  }
  const result = ResultHeadSchema.safeParse(raw);
  if (result.success) {
    return { kind: 'malformed-result', id: result.data.id };
  }
  const stream = StreamMessageHeadSchema.safeParse(raw);
  if (stream.success) {
    return { kind: 'malformed-stream', streamId: stream.data.message.streamId };
  }
  return { kind: 'malformed', line: describeMalformed('from the core', raw, FROM_CORE_TYPES) };
};
