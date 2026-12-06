import type { ApiErrorBody } from '@relay/shared/api';
import { IpcStreamIdSchema } from '@relay/shared/ipc';
import { z } from 'zod';
import type { FromCore } from './from-core';
import { describeMalformed } from './malformed-message';
import { MessageIdSchema, type ToCore, ToCoreSchema } from './to-core';

const MALFORMED_REQUEST: ApiErrorBody = {
  code: 'validation_failed',
  message: 'Malformed core request',
};

const REFUSED = { ok: false, error: MALFORMED_REQUEST } as const;

const InvokeHeadSchema = z.object({ type: z.literal('invoke'), id: MessageIdSchema });
const MobileInvokeHeadSchema = z.object({ type: z.literal('mobile.invoke'), id: MessageIdSchema });
const StreamStartHeadSchema = z.object({
  type: z.literal('stream.start'),
  envelope: z.object({ streamId: IpcStreamIdSchema }),
});
const PlatformResultHeadSchema = z.object({
  type: z.literal('platform.result'),
  id: MessageIdSchema,
});

const TO_CORE_TYPES: ReadonlySet<string> = new Set(
  ToCoreSchema.options.map((option) => option.shape.type.value),
);

export type ToCoreReading =
  | { readonly kind: 'message'; readonly message: ToCore }
  | { readonly kind: 'malformed-platform-result'; readonly id: number }
  | { readonly kind: 'reply'; readonly reply: FromCore };

export const readToCore = (raw: unknown): ToCoreReading => {
  const parsed = ToCoreSchema.safeParse(raw);
  if (parsed.success) {
    return { kind: 'message', message: parsed.data };
  }
  const invoke = InvokeHeadSchema.safeParse(raw);
  if (invoke.success) {
    return { kind: 'reply', reply: { type: 'invoke.result', id: invoke.data.id, result: REFUSED } };
  }
  const mobile = MobileInvokeHeadSchema.safeParse(raw);
  if (mobile.success) {
    return { kind: 'reply', reply: { type: 'mobile.result', id: mobile.data.id, result: REFUSED } };
  }
  const streamStart = StreamStartHeadSchema.safeParse(raw);
  if (streamStart.success) {
    const { streamId } = streamStart.data.envelope;
    const message = { streamId, kind: 'error', error: MALFORMED_REQUEST } as const;
    return { kind: 'reply', reply: { type: 'stream.message', message } };
  }
  const platformResult = PlatformResultHeadSchema.safeParse(raw);
  if (platformResult.success) {
    return { kind: 'malformed-platform-result', id: platformResult.data.id };
  }
  const line = describeMalformed('to the core', raw, TO_CORE_TYPES);
  return { kind: 'reply', reply: { type: 'log', level: 'warn', line } };
};
