import type { ChatConversationEntry } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import {
  type AgentRun,
  type ChatAttentionItem,
  type ChatConversationId,
  ThreadIdSchema,
} from '@relay/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { discordRunKeys } from '../src/features/next/discord-runs';
import {
  filteredSections,
  nextCountOf,
  type NextInput,
  nextSections,
} from '../src/features/next/next-model';
import { withSeen } from '../src/features/next/seen-runs';
import { agentRun, agentSnapshot } from './support/agent-bridge';
import { chatMessage } from './support/chat-messages';
import { ENVIRONMENT, failedCheck, startedCheck } from './support/discord-checks';
import { serverThread } from './support/thread-fixtures';

const NOW = new Date('2026-12-30T10:42:00.000Z');

const minutesAgo = (minutes: number): string =>
  new Date(NOW.getTime() - minutes * 60_000).toISOString();

const EMPTY: NextInput = {
  attention: [],
  entries: [],
  overview: [],
  discordRuns: new Set(),
  threads: [],
  seen: [],
  postponed: new Set(),
  postponedListed: false,
  now: NOW,
};

const keysOf = (input: Partial<NextInput>) =>
  Object.fromEntries(
    nextSections({ ...EMPTY, ...input }).map(({ id, items }) => [id, items.map(({ key }) => key)]),
  );

const run = (id: string, state: AgentRun['state'], minutes: number, patch = {}): AgentRun =>
  agentRun({ source: 't3', id, state, updatedAt: minutesAgo(minutes), ...patch });

const reading = (runs: AgentRun[]) => [agentSnapshot({ source: 't3', runs })];

describe('what is next', () => {
  let entries: readonly ChatConversationEntry[] = [];

  const entryOf = (id: ChatConversationId, patch: Partial<ChatConversationEntry['conversation']>) =>
    entries
      .filter(({ conversation }) => conversation.id === id)
      .map(({ connection, conversation }) => ({
        connection,
        conversation: { ...conversation, ...patch },
      }));

  const attention = (conversationId: ChatConversationId, minutes: number): ChatAttentionItem => ({
    message: chatMessage(new Date(minutesAgo(minutes)), { conversationId }),
    isMention: true,
  });

  beforeAll(async () => {
    const client = createDemoChatClient();
    const [connections, conversations] = await Promise.all([
      client.listConnections(),
      client.listConversations(),
    ]);
    entries = conversations.flatMap((conversation) =>
      connections
        .filter(({ id }) => id === conversation.connectionId)
        .map((connection) => ({ connection, conversation })),
    );
  });

  it('keeps the sections in one order and counts only what waits for the owner', () => {
    const sections = nextSections({
      ...EMPTY,
      attention: [attention(demoChatIds.general, 5)],
      entries: entryOf(demoChatIds.general, { lastReadTs: null }),
      overview: reading([
        run('waiting', 'needsMe', 5),
        run('done', 'done', 5),
        run('busy', 'working', 1),
      ]),
      threads: [serverThread('Zmluva', { unread: true })],
    });

    expect(sections.map(({ id, items }) => [id, items.length])).toEqual([
      ['messages', 1],
      ['attention', 1],
      ['postponed', 0],
      ['threads', 0],
      ['done', 1],
      ['mail', 1],
    ]);
    expect(nextCountOf(sections)).toBe(2);
    expect(filteredSections(sections, 'todo').map(({ id }) => id)).toEqual([
      'messages',
      'attention',
      'postponed',
    ]);
  });

  it('puts waiting runs from the oldest before failed ones from the newest', () => {
    expect(
      keysOf({
        overview: reading([
          run('failed-new', 'failed', 1),
          run('waiting-old', 'needsMe', 90),
          run('failed-old', 'failed', 60),
          run('waiting-new', 'needsMe', 10),
        ]),
      }).attention,
    ).toEqual(['t3:waiting-old', 't3:waiting-new', 't3:failed-new', 't3:failed-old']);
  });

  it('drops a message once its conversation is read, hidden or gone', () => {
    const item = attention(demoChatIds.general, 5);
    const older = attention(demoChatIds.zuzana, 30);
    const unread = [
      ...entryOf(demoChatIds.general, { lastReadTs: null }),
      ...entryOf(demoChatIds.zuzana, { lastReadTs: null }),
    ];

    expect(keysOf({ attention: [older, item], entries: unread }).messages).toEqual([
      `message:${demoChatIds.general}`,
      `message:${demoChatIds.zuzana}`,
    ]);
    expect(
      keysOf({
        attention: [item],
        entries: entryOf(demoChatIds.general, { lastReadTs: item.message.ts }),
      }).messages,
    ).toEqual([]);
    expect(keysOf({ attention: [item], entries: [] }).messages).toEqual([]);
  });

  it('keeps a reply hidden in a thread apart from the read state of its channel', () => {
    const { message } = attention(demoChatIds.general, 5);
    const threadTs = '1700000000.000001';
    const reply = { isMention: false, message: { ...message, threadTs } };
    const shared = { isMention: false, message: { ...message, threadTs, alsoInChannel: true } };
    const channel = attention(demoChatIds.general, 6);
    const entriesReadTo = (lastReadTs: string | null) =>
      entryOf(demoChatIds.general, { lastReadTs });
    const threadKey = `thread:${demoChatIds.general}:${threadTs}`;

    expect(keysOf({ attention: [reply, channel], entries: entriesReadTo(null) })).toMatchObject({
      messages: [`message:${demoChatIds.general}`],
      threads: [threadKey],
    });
    expect(
      keysOf({ attention: [reply, channel], entries: entriesReadTo(message.ts) }),
    ).toMatchObject({ messages: [], threads: [threadKey] });
    expect(keysOf({ attention: [shared], entries: entriesReadTo(message.ts) })).toMatchObject({
      messages: [],
      threads: [],
    });
  });

  it('shows a finished run for a day or until it is opened, and a failed one always', () => {
    const finished = run('export', 'done', 30);
    const seen = withSeen([], finished, NOW);

    expect(keysOf({ overview: reading([finished]) }).done).toEqual(['t3:export']);
    expect(keysOf({ overview: reading([finished]), seen }).done).toEqual([]);
    expect(keysOf({ overview: reading([run('export', 'done', 24 * 60)]) }).done).toEqual([]);
    expect(
      keysOf({ overview: reading([run('export', 'failed', 3 * 24 * 60)]), seen }).attention,
    ).toEqual(['t3:export']);
  });

  it('joins a check from Discord with its run instead of adding a second row', () => {
    const checks = [startedCheck('thread'), startedCheck('unknown'), failedCheck('failed')];
    const joined = run(`${ENVIRONMENT}/thread`, 'done', 3);
    const sections = nextSections({
      ...EMPTY,
      overview: reading([joined, joined, run('other', 'done', 4)]),
      discordRuns: discordRunKeys(checks),
    });

    expect(sections.flatMap(({ items }) => items)).toEqual([
      expect.objectContaining({ key: `t3:${ENVIRONMENT}/thread`, fromDiscord: true }),
      expect.objectContaining({ key: 't3:other', fromDiscord: false }),
    ]);
  });

  it('leaves out mail that is already read', () => {
    const read = serverThread('Prečítané', { id: ThreadIdSchema.parse('read'), unread: false });
    const older = serverThread('Staršie', {
      id: ThreadIdSchema.parse('older'),
      unread: true,
      lastMessageAt: minutesAgo(300),
    });
    const newer = serverThread('Novšie', {
      id: ThreadIdSchema.parse('newer'),
      unread: true,
      lastMessageAt: minutesAgo(3),
    });

    expect(keysOf({ threads: [read, older, newer] }).mail).toEqual(['mail:newer', 'mail:older']);
  });
});
