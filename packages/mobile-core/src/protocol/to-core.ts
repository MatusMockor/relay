import {
  IpcInvokeEnvelopeSchema,
  IpcStreamCancelEnvelopeSchema,
  IpcStreamStartEnvelopeSchema,
} from '@relay/shared/ipc';
import { z } from 'zod';
import { MobileRequestSchema } from './mobile-request';
import { PlatformResultSchema } from './platform-call';

export const MessageIdSchema = z.number().int().nonnegative();

export const CorePowerEventSchema = z.enum(['suspend', 'resume']);
export type CorePowerEvent = z.infer<typeof CorePowerEventSchema>;

export const ToCoreSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('invoke'), id: MessageIdSchema, envelope: IpcInvokeEnvelopeSchema }),
  z.object({ type: z.literal('mobile.invoke'), id: MessageIdSchema, request: MobileRequestSchema }),
  z.object({ type: z.literal('stream.start'), envelope: IpcStreamStartEnvelopeSchema }),
  z.object({ type: z.literal('stream.cancel'), envelope: IpcStreamCancelEnvelopeSchema }),
  z.object({
    type: z.literal('platform.result'),
    id: MessageIdSchema,
    result: PlatformResultSchema,
  }),
  z.object({ type: z.literal('power'), event: CorePowerEventSchema }),
  z.object({ type: z.literal('socket'), message: z.unknown() }),
  z.object({ type: z.literal('shutdown') }),
]);
export type ToCore = z.infer<typeof ToCoreSchema>;
