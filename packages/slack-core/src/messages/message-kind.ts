import type { ChatTs } from '@relay/shared/domain';
import type { SlackMessage } from '../api/slack-schemas';
import { tsOrNull } from './slack-timestamp';

const SYSTEM_SUBTYPES: ReadonlySet<string> = new Set([
  ...['archive', 'join', 'leave', 'name', 'purpose', 'topic', 'unarchive'].flatMap((change) => [
    `channel_${change}`,
    `group_${change}`,
  ]),
  'bot_add',
  'bot_remove',
  'channel_convert_to_private',
  'channel_posting_permissions',
  'pinned_item',
  'reminder_add',
  'tombstone',
]);

export const isSystemMessage = (message: SlackMessage): boolean =>
  message.hidden === true || SYSTEM_SUBTYPES.has(message.subtype ?? '');

export const isBroadcastReply = (message: SlackMessage): boolean =>
  message.subtype === 'thread_broadcast';

export const parentTsOf = (message: Pick<SlackMessage, 'ts' | 'thread_ts'>): ChatTs | null => {
  const threadTs = tsOrNull(message.thread_ts);
  return threadTs === message.ts ? null : threadTs;
};
