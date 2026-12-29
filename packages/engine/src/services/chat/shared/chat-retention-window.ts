import { CHAT_RETENTION_DAYS, type ChatTs } from '@relay/shared/domain';
import type { Clock } from '../../../ports/clock';
import { chatTsOf } from './chat-ts';

const DAY_MS = 24 * 60 * 60 * 1_000;

export const retentionCutoff = (clock: Clock): Date =>
  new Date(clock.now().getTime() - CHAT_RETENTION_DAYS * DAY_MS);

export const retentionCutoffTs = (clock: Clock): ChatTs => chatTsOf(retentionCutoff(clock));

export const isRetained = (message: { readonly sentAt: string }, cutoff: Date): boolean =>
  Date.parse(message.sentAt) >= cutoff.getTime();
