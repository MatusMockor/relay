import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import type { ChatHistoryRequest } from '@relay/engine';
import { ChatBlockSchema, ChatFileSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  accessOf,
  channel,
  directMessage,
  providerFor,
  slackMessage,
  slackTs,
  slackUser,
} from './support/slack';

const NEWEST: ChatHistoryRequest = {
  externalId: 'C1',
  oldest: null,
  latest: null,
  cursor: null,
  limit: 50,
};

describe('SlackChatProvider reading', () => {
  let stub: SlackStub;

  const historyOf = async (request: Partial<ChatHistoryRequest> = {}) =>
    providerFor(stub).history(accessOf(stub), { ...NEWEST, ...request });

  beforeEach(async () => {
    stub = await startSlackStub();
    stub.users.push(slackUser('U1ALICE', 'Alica'), slackUser('U2BOB', 'Bob'));
    stub.conversations.push(channel('C1', 'general'));
  });

  afterEach(async () => {
    await stub.close();
  });

  it('lists every kind of conversation across pages with muted ones marked', async () => {
    stub.pageSize = 2;
    stub.conversations.push(
      channel('C2', 'tajny', { is_private: true, topic: { value: 'A &amp; B' }, muted: true }),
      directMessage('D1', 'U1ALICE', { last_read: slackTs(3) }),
      { id: 'G1', name: 'mpdm-owner--alica--bob-1', is_mpim: true, is_private: true },
      channel('C3', 'stary', { is_archived: true }),
      directMessage('D9', 'U9GONE'),
    );

    const provider = providerFor(stub);
    await provider.members(accessOf(stub));
    const conversations = await provider.conversations(accessOf(stub));

    const base = { topic: null, memberId: null, muted: false, archived: false, lastReadTs: null };
    expect(conversations).toEqual([
      { ...base, externalId: 'C1', kind: 'channel', name: 'general' },
      {
        ...base,
        externalId: 'C2',
        kind: 'privateChannel',
        name: 'tajny',
        topic: 'A & B',
        muted: true,
      },
      {
        ...base,
        externalId: 'D1',
        kind: 'direct',
        name: 'Alica',
        memberId: 'U1ALICE',
        lastReadTs: slackTs(3),
      },
      { ...base, externalId: 'G1', kind: 'group', name: 'Alica, Bob' },
      { ...base, externalId: 'C3', kind: 'channel', name: 'stary', archived: true },
      { ...base, externalId: 'D9', kind: 'direct', name: 'U9GONE', memberId: 'U9GONE' },
    ]);
  });

  it('reads one conversation with its read mark and keeps the known mute', async () => {
    stub.conversations.push(
      channel('C2', 'tichy', { muted: true, last_read: slackTs(7) }),
      channel('C3', 'cudzi', { is_member: false }),
    );
    const provider = providerFor(stub);
    await provider.conversations(accessOf(stub));

    expect(await provider.conversation(accessOf(stub), 'C2')).toMatchObject({
      muted: true,
      lastReadTs: slackTs(7),
    });
    expect(await provider.conversation(accessOf(stub), 'C3')).toBeNull();
    expect(await provider.conversation(accessOf(stub), 'C404')).toBeNull();
  });

  it('pages through history and returns each page from the oldest', async () => {
    stub.messages.set('C1', [slackMessage(1), slackMessage(2), slackMessage(3)]);

    const first = await historyOf({ limit: 2 });
    const second = await historyOf({ limit: 2, cursor: first.nextCursor });

    expect(first.messages.map(({ ts }) => ts)).toEqual([slackTs(2), slackTs(3)]);
    expect(second.messages.map(({ ts }) => ts)).toEqual([slackTs(1)]);
    expect(second.nextCursor).toBeNull();
  });

  it('maps a message with its author, reactions and files', async () => {
    stub.fileInfo.set('F2', { id: 'F2', name: 'shared.pdf', mimetype: 'application/pdf', size: 9 });
    stub.messages.set('C1', [
      slackMessage(1, {
        thread_ts: slackTs(1),
        reply_count: 2,
        latest_reply: slackTs(9),
        edited: { user: 'U1ALICE', ts: slackTs(5) },
        reactions: [{ name: 'tada', count: 3, users: ['U0OWNER', 'U2BOB'] }],
        files: [
          {
            id: 'F1',
            name: 'a.png',
            mimetype: 'image/png',
            size: 5,
            url_private: 'https://x.test',
          },
          { id: 'F2', file_access: 'check_file_info' },
          { id: 'F3', name: 'doc', is_external: true, external_url: 'https://docs.test/1' },
          { id: 'F4', mode: 'tombstone' },
        ],
      }),
    ]);

    const [message] = (await historyOf()).messages;

    expect(message).toMatchObject({
      externalId: 'C1',
      ts: slackTs(1),
      threadTs: null,
      authorId: 'U1ALICE',
      authorName: 'Alica',
      authorAvatarUrl: 'https://avatars.slack.test/U1ALICE.png',
      sentAt: '2026-12-29T10:26:40.000Z',
      editedAt: '2026-12-29T10:26:40.000Z',
      text: 'Správa 1',
      reactions: [{ name: 'tada', count: 3, memberIds: ['U0OWNER', 'U2BOB'] }],
      replyCount: 2,
      isSystem: false,
      alsoInChannel: false,
    });
    expect(message?.files).toEqual([
      {
        id: 'F1',
        name: 'a.png',
        mimeType: 'image/png',
        sizeBytes: 5,
        isImage: true,
        externalUrl: null,
      },
      {
        id: 'F2',
        name: 'shared.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 9,
        isImage: false,
        externalUrl: null,
      },
      {
        id: 'F3',
        name: 'doc',
        mimeType: 'application/octet-stream',
        sizeBytes: 0,
        isImage: false,
        externalUrl: 'https://docs.test/1',
      },
    ]);
    expect(message?.files.every((file) => ChatFileSchema.safeParse(file).success)).toBe(true);
    expect(message?.blocks.every((block) => ChatBlockSchema.safeParse(block).success)).toBe(true);
  });

  it('marks what the unread and mention rules need', async () => {
    stub.usergroups.push(
      { id: 'S1', handle: 'vyvoj', users: ['U0OWNER'] },
      { id: 'S2', handle: 'obchod', users: ['U2BOB'] },
    );
    const richMention = {
      type: 'rich_text',
      elements: [{ type: 'rich_text_section', elements: [{ type: 'user', user_id: 'U0OWNER' }] }],
    };
    stub.messages.set('C1', [
      slackMessage(1, { text: 'bežná <@U2BOB>' }),
      slackMessage(2, { text: '<@U0OWNER> pozri' }),
      slackMessage(3, { text: '<!here>' }),
      slackMessage(4, { text: '<!subteam^S1>' }),
      slackMessage(5, { text: '<!subteam^S2>' }),
      slackMessage(6, { text: '&lt;!channel&gt;' }),
      slackMessage(7, { text: '<!channel>', user: 'U0OWNER' }),
      slackMessage(8, { text: '', blocks: [richMention] }),
      slackMessage(9, { subtype: 'channel_join' }),
      slackMessage(10, { hidden: true, subtype: 'tombstone' }),
      slackMessage(11, { subtype: 'thread_broadcast', thread_ts: slackTs(1) }),
      slackMessage(12, { thread_ts: slackTs(1) }),
    ]);

    const { messages } = await historyOf();

    const withFlag = (flag: 'mentionsSelf' | 'isSystem' | 'alsoInChannel') =>
      messages.filter((message) => message[flag]).map(({ ts }) => Number(ts.slice(-2)));
    expect(withFlag('mentionsSelf')).toEqual([2, 3, 4, 8]);
    expect(withFlag('isSystem')).toEqual([9, 10]);
    expect(withFlag('alsoInChannel')).toEqual([11]);
    expect(messages.map(({ ts }) => ts)).not.toContain(slackTs(12));
    expect(messages.at(-1)?.threadTs).toBe(slackTs(1));
    expect(messages[3]?.text).toBe('@vyvoj');
  });

  it('names bots, unknown people and channels without failing the page', async () => {
    stub.conversations.push(channel('C7', 'verejny', { is_member: false }));
    stub.messages.set('C1', [
      { ts: 'nonsense' },
      slackMessage(1, { user: undefined, bot_id: 'B1', bot_profile: { name: 'Robot' } }),
      slackMessage(2, { user: 'U0OWNER', bot_id: 'BRELAY', bot_profile: { name: 'Relay osobne' } }),
      slackMessage(3, { user: 'U404', text: '<@U404> v <#C7>' }),
      slackMessage(4, { subtype: 'budúci_typ' }),
    ]);

    const { messages } = await historyOf();

    expect(messages.map(({ authorName }) => authorName)).toEqual([
      'Robot',
      'Olívia',
      null,
      'Alica',
    ]);
    expect(messages[2]?.text).toBe('@U404 v #verejny');
  });

  it('asks for an unknown person only once', async () => {
    stub.messages.set('C1', [slackMessage(1), slackMessage(2, { user: 'U404' })]);
    const provider = providerFor(stub);

    await provider.history(accessOf(stub), NEWEST);
    await provider.history(accessOf(stub), NEWEST);

    expect(stub.requestsTo('users.info').map(({ params }) => params.user)).toEqual([
      'U1ALICE',
      'U404',
    ]);
  });

  it('reads a thread with its parent first', async () => {
    stub.messages.set('C1', [
      slackMessage(1, { thread_ts: slackTs(1), reply_count: 1 }),
      slackMessage(2, { thread_ts: slackTs(1) }),
      slackMessage(3),
    ]);

    const { messages } = await providerFor(stub).replies(accessOf(stub), {
      externalId: 'C1',
      threadTs: slackTs(1),
      oldest: null,
      cursor: null,
      limit: 100,
    });

    expect(messages.map(({ ts, threadTs }) => [ts, threadTs])).toEqual([
      [slackTs(1), null],
      [slackTs(2), slackTs(1)],
    ]);
  });

  it('lists members and custom emoji with aliases unchanged', async () => {
    stub.pageSize = 2;
    stub.users.push(slackUser('U3', '', { is_bot: true, name: 'robot', real_name: null }));
    Object.assign(stub.emoji, {
      parrot: 'https://emoji.test/parrot.gif',
      papagaj: 'alias:parrot',
      palec: 'alias:thumbsup',
      zly: 'javascript:alert(1)',
    });
    const provider = providerFor(stub);

    const members = await provider.members(accessOf(stub));

    expect(members.map(({ displayName, isBot }) => [displayName, isBot])).toEqual([
      ['Olívia', false],
      ['Alica', false],
      ['Bob', false],
      ['robot', true],
    ]);
    expect(await provider.member(accessOf(stub), 'U2BOB')).toMatchObject({ displayName: 'Bob' });
    expect(await provider.member(accessOf(stub), 'U404')).toBeNull();
    expect(await provider.customEmoji(accessOf(stub))).toEqual([
      { name: 'parrot', url: 'https://emoji.test/parrot.gif' },
      { name: 'papagaj', url: 'alias:parrot' },
      { name: 'palec', url: 'alias:thumbsup' },
    ]);
  });

  it('searches messages and finds their thread', async () => {
    stub.searchMatches = [
      {
        channel: { id: 'C1', name: 'general' },
        ts: slackTs(2),
        user: 'U1ALICE',
        username: 'alica',
        text: 'nájdené &lt;tu&gt;',
        permalink: `https://acme.slack.test/archives/C1/p1?thread_ts=${slackTs(1)}&cid=C1`,
      },
      { channel: { id: 'C1' } },
    ];

    const hits = await providerFor(stub).search(accessOf(stub), { query: 'tu', limit: 20 });

    expect(hits).toMatchObject([
      {
        externalId: 'C1',
        conversationName: 'general',
        threadTs: slackTs(1),
        authorName: 'alica',
        text: 'nájdené <tu>',
      },
    ]);
    expect(stub.requestsTo('search.messages')[0]?.params).toMatchObject({
      query: 'tu',
      count: '20',
    });
  });
});
