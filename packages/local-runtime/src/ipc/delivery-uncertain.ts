import type { ApiErrorBody } from '@relay/shared/api';
import { IpcInvokeEnvelopeSchema } from '@relay/shared/ipc';

const DELIVERING_CHANNELS: ReadonlySet<string> = new Set([
  'local.send',
  'local.chat.messages.send',
  'local.agentWork.reply',
  'local.agentWork.decide',
  'local.agentWork.start',
]);

export const deliversOn = (channel: string): boolean => DELIVERING_CHANNELS.has(channel);

export const channelOfEnvelope = (envelope: unknown): string | null =>
  IpcInvokeEnvelopeSchema.safeParse(envelope).data?.channel ?? null;

export const uncertainOn = (channel: string | null, error: ApiErrorBody): ApiErrorBody =>
  channel !== null && deliversOn(channel) ? { ...error, delivery: 'uncertain' } : error;
