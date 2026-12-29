import {
  type ChatConnection,
  type ChatConversation,
  ChatConnectionIdSchema,
  chatConversationId,
  type ThreadSummary,
} from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { conversationItem, type ListItem, threadItem } from '../src/features/mail/list-items';
import { replacementKeyOf } from '../src/features/mail/selection-fallback';
import { type ListSource, mergeSources } from '../src/features/sources/merge-sources';
import { sourceStatusOf } from '../src/features/sources/source-status';
import { bulkThread } from './support/bulk-demo-threads';

const BASE = Date.UTC(2026, 11, 15, 12, 0);
const at = (minutesAgo: number): string => new Date(BASE - minutesAgo * 60_000).toISOString();

const mail = (index: number, minutesAgo: number): ListItem => {
  const thread: ThreadSummary = {
    ...bulkThread(index, new Date(BASE)),
    lastMessageAt: at(minutesAgo),
  };
  return threadItem(thread);
};

const connection: ChatConnection = {
  id: ChatConnectionIdSchema.parse('slack_T01_U01'),
  provider: 'slack',
  workspaceName: 'Acme',
  workspaceUrl: 'https://acme.slack.com',
  workspaceIconUrl: null,
  selfMemberId: 'U01',
  selfName: 'Ján',
  status: 'ok',
  lastError: null,
  canWrite: true,
  agentAccess: false,
  showAll: true,
};

const chat = (externalId: string, minutesAgo: number): ListItem => {
  const conversation: ChatConversation = {
    id: chatConversationId(connection.id, externalId),
    connectionId: connection.id,
    kind: 'channel',
    name: externalId,
    topic: null,
    memberId: null,
    muted: false,
    archived: false,
    visible: true,
    lastReadTs: null,
    latest: { authorName: 'Eva', text: 'ahoj', ts: '1765800000.000000', sentAt: at(minutesAgo) },
    unreadCount: 0,
    mentionCount: 0,
  };
  return conversationItem({ connection, conversation });
};

const source = (
  id: ListSource['id'],
  items: readonly ListItem[],
  rest: Partial<ListSource> = {},
): ListSource => ({ id, items, status: 'ready', hasMore: false, pageFailed: false, ...rest });

const keys = (items: readonly ListItem[]): string[] => items.map((item) => item.key);

describe('mergeSources', () => {
  it('orders complete sources by time', () => {
    const [m1, m2, c1, c2] = [mail(1, 5), mail(2, 30), chat('C1', 10), chat('C2', 90)];

    const merged = mergeSources([source('mail', [m1, m2]), source('chat', [c1, c2])]);

    expect(keys(merged.items)).toEqual(keys([m1, c1, m2, c2]));
    expect(merged.edge).toBeNull();
  });

  it('hides everything older than the last loaded mail while more mail exists', () => {
    const [m1, m2, m3] = [mail(1, 5), mail(2, 30), mail(3, 60)];
    const [c1, c2] = [chat('C1', 10), chat('C2', 45)];

    const first = mergeSources([
      source('mail', [m1, m2], { hasMore: true }),
      source('chat', [c1, c2]),
    ]);
    const second = mergeSources([source('mail', [m1, m2, m3]), source('chat', [c1, c2])]);

    expect(keys(first.items)).toEqual(keys([m1, c1, m2]));
    expect(first.edge).toBe('mail');
    expect(keys(second.items)).toEqual(keys([m1, c1, m2, c2, m3]));
    expect(keys(second.items).slice(0, first.items.length)).toEqual(keys(first.items));
  });

  it('uses the newest boundary when both sources have more pages', () => {
    const [m1, m2, c1, c2] = [mail(1, 5), mail(2, 60), chat('C1', 10), chat('C2', 20)];

    const merged = mergeSources([
      source('mail', [m1, m2], { hasMore: true }),
      source('chat', [c1, c2], { hasMore: true }),
    ]);

    expect(keys(merged.items)).toEqual(keys([m1, c1, c2]));
    expect(merged.edge).toBe('chat');
  });

  it('keeps one stable order for equal timestamps, also on the boundary', () => {
    const [m1, m2, c1, c2] = [mail(1, 10), mail(2, 10), chat('C1', 10), chat('C2', 10)];

    const forward = mergeSources([source('mail', [m1, m2]), source('chat', [c1, c2])]);
    const reversed = mergeSources([source('chat', [c2, c1]), source('mail', [m2, m1])]);
    const partial = mergeSources([
      source('mail', [m1, m2], { hasMore: true }),
      source('chat', [c1, c2]),
    ]);

    expect(new Set(keys(forward.items)).size).toBe(4);
    expect(keys(reversed.items)).toEqual(keys(forward.items));
    expect(keys(forward.items).slice(0, partial.items.length)).toEqual(keys(partial.items));
    expect(keys(partial.items)).toEqual(expect.arrayContaining(keys([m1, m2])));
  });

  it('leaves a failed source out and keeps the other one', () => {
    const m1 = mail(1, 5);

    const merged = mergeSources([source('mail', [m1]), source('chat', [], { status: 'failed' })]);

    expect(keys(merged.items)).toEqual([m1.key]);
    expect(merged).toMatchObject({ loading: false, failed: ['chat'] });
  });

  it('loads on when a source has more pages and no items yet', () => {
    const c1 = chat('C1', 10);
    const starved = source('mail', [], { hasMore: true });

    expect(mergeSources([starved, source('chat', [c1])])).toMatchObject({
      loading: true,
      starved: 'mail',
    });
    const failed = mergeSources([{ ...starved, pageFailed: true }, source('chat', [c1])]);
    expect(failed).toMatchObject({ loading: false, failed: ['mail'] });
    expect(keys(failed.items)).toEqual([c1.key]);
  });
});

describe('source status', () => {
  const query = { data: undefined, failureCount: 0, errorUpdateCount: 0 };

  it('fails after the first error and stays usable with cached data', () => {
    expect(sourceStatusOf([query])).toBe('loading');
    expect(sourceStatusOf([{ ...query, failureCount: 1 }, query])).toBe('failed');
    expect(sourceStatusOf([{ ...query, errorUpdateCount: 1 }])).toBe('failed');
    expect(sourceStatusOf([{ data: [], failureCount: 2, errorUpdateCount: 1 }])).toBe('ready');
  });
});

describe('selection in a mixed list', () => {
  it('replaces a removed mail with the conversation that took its place', () => {
    const [m1, c1, m2] = [mail(1, 5), chat('C1', 10), mail(2, 30)];

    expect(replacementKeyOf(m1.key, [m1, c1, m2], { items: [c1, m2], hasMore: true })).toBe(c1.key);
  });

  it('waits for a conversation that only fell behind the boundary', () => {
    const [m0, m1, c1] = [mail(0, 1), mail(1, 5), chat('C1', 10)];

    expect(replacementKeyOf(c1.key, [m1, c1], { items: [m0, m1], hasMore: true })).toBeNull();
  });
});
