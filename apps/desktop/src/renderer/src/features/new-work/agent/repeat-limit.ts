import { SOURCE_NAME } from '../../agents/source-meta';
import type { AgentAttempt, Attempt } from '../state/new-work-draft';
import { EXPIRED, REPLACED } from './work-copy';

const PAPERCLIP_REPEAT_MS = 6 * 24 * 60 * 60 * 1000;

export const isRepeatExpired = (
  { source, sentAt }: Pick<AgentAttempt, 'source' | 'sentAt'>,
  now: Date = new Date(),
): boolean => source === 'paperclip' && now.getTime() - Date.parse(sentAt) > PAPERCLIP_REPEAT_MS;

export const whyNotRepeat = (attempt: Attempt | null, replaced: boolean): string | null => {
  if (attempt === null || attempt.source === 't3') {
    return null;
  }
  if (replaced) {
    return REPLACED.sent(SOURCE_NAME[attempt.source]);
  }
  return isRepeatExpired(attempt) ? EXPIRED : null;
};
