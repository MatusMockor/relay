import { ApiErrorBodySchema } from '@relay/shared/api';
import { IpcStreamMessageSchema } from '@relay/shared/ipc';
import { z } from 'zod';
import { MailPageResultSchema } from '../mail/mail-page-result';
import { PlatformCallSchema } from './platform-call';
import { MessageIdSchema } from './to-core';

export const CoreLogLevelSchema = z.enum(['debug', 'info', 'warn', 'error']);
export type CoreLogLevel = z.infer<typeof CoreLogLevelSchema>;

export const IpcResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), data: z.unknown() }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

const MobileResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), data: MailPageResultSchema }),
  z.object({ ok: z.literal(false), error: ApiErrorBodySchema }),
]);

export const FromCoreSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('boot.failed'), error: ApiErrorBodySchema }),
  z.object({ type: z.literal('invoke.result'), id: MessageIdSchema, result: IpcResultSchema }),
  z.object({ type: z.literal('mobile.result'), id: MessageIdSchema, result: MobileResultSchema }),
  z.object({ type: z.literal('stream.message'), message: IpcStreamMessageSchema }),
  z.object({ type: z.literal('platform.call'), id: MessageIdSchema, call: PlatformCallSchema }),
  z.object({ type: z.literal('log'), level: CoreLogLevelSchema, line: z.string() }),
  z.object({ type: z.literal('socket'), message: z.unknown() }),
  z.object({ type: z.literal('closed') }),
]);
export type FromCore = z.infer<typeof FromCoreSchema>;
