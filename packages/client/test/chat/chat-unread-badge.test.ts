import { chatUnreadBadge } from '@relay/client';
import { describe, expect, it } from 'vitest';

const counts = { muted: false, unreadCount: 5, mentionCount: 2 };

describe('chatUnreadBadge', () => {
  it.each(['direct', 'group'] as const)('counts every unread message in a %s', (kind) => {
    expect(chatUnreadBadge({ ...counts, kind })).toBe(5);
  });

  it.each(['channel', 'privateChannel'] as const)('counts only mentions in a %s', (kind) => {
    expect(chatUnreadBadge({ ...counts, kind })).toBe(2);
  });

  it.each(['direct', 'group', 'channel', 'privateChannel'] as const)(
    'counts only mentions in a muted %s',
    (kind) => {
      expect(chatUnreadBadge({ ...counts, kind, muted: true })).toBe(2);
      expect(chatUnreadBadge({ ...counts, kind, muted: true, mentionCount: 0 })).toBe(0);
    },
  );
});
