import { CHAT_CONNECTION_ID } from '@relay/engine/testing/chat';
import { type ChatConversation, chatConversationId } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CHAT_CADENCE } from '../../src';
import { rankConversations } from '../../src/chat/chat-temperature';

const NOW = Date.parse('2026-11-15T10:00:00.000Z');
const HOUR = 60 * 60_000;

const conversation = (
  externalId: string,
  hoursAgo: number,
  overrides: Partial<ChatConversation> = {},
): ChatConversation => ({
  id: chatConversationId(CHAT_CONNECTION_ID, externalId),
  connectionId: CHAT_CONNECTION_ID,
  kind: 'channel',
  name: externalId,
  topic: null,
  memberId: null,
  muted: false,
  archived: false,
  visible: true,
  lastReadTs: null,
  latest: {
    authorName: 'Boris',
    text: '',
    ts: '1700000000.000000',
    sentAt: new Date(NOW - hoursAgo * HOUR).toISOString(),
  },
  unreadCount: 0,
  mentionCount: 0,
  ...overrides,
});

const rank = (conversations: ChatConversation[], opened: ChatConversation[] = []) =>
  rankConversations(
    conversations,
    new Map(opened.map(({ id }) => [id, NOW - 1])),
    NOW,
    DEFAULT_CHAT_CADENCE,
  ).map(({ conversation: { name }, temperature }) => `${name}:${temperature}`);

describe('chat conversation ranking', () => {
  it('groups conversations by activity', () => {
    expect(
      rank([
        conversation('stary', 24 * 20),
        conversation('kanal', 2),
        conversation('dm', 3, { kind: 'direct' }),
        conversation('tichy', 1, { muted: true }),
        conversation('prazdny', 0, { latest: null }),
      ]),
    ).toEqual(['dm:hot', 'kanal:warm', 'tichy:cold', 'stary:cold', 'prazdny:cold']);
  });

  it('puts the opened conversation first even when it is muted', () => {
    const muted = conversation('tichy', 24 * 20, { muted: true });

    expect(rank([conversation('dm', 1, { kind: 'direct' }), muted], [muted])).toEqual([
      'tichy:hot',
      'dm:hot',
    ]);
  });

  it('limits the size of the frequent groups', () => {
    const direct = Array.from({ length: 60 }, (_, index) =>
      conversation(`d${String(index)}`, index / 10, { kind: 'direct' }),
    );
    const temperatures = rank(direct).map((entry) => entry.split(':')[1]);

    expect(temperatures.filter((value) => value === 'hot')).toHaveLength(10);
    expect(temperatures.filter((value) => value === 'warm')).toHaveLength(40);
    expect(temperatures.filter((value) => value === 'cold')).toHaveLength(10);
  });
});
