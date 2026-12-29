import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import type { ChatHistoryRequest } from '@relay/engine';
import { ChatBlockSchema, ChatFileSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { accessOf, channel, providerFor, slackMessage, slackTs, slackUser } from './support/slack';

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
      slackMessage(13, { text: '`<@U0OWNER>` a ```<!channel>```' }),
      slackMessage(14, {
        text: '',
        blocks: [{ type: 'section', fields: [{ type: 'mrkdwn', text: '<@U0OWNER>' }] }],
      }),
      slackMessage(15, { attachments: [{ text: 'citované <@U0OWNER>' }] }),
    ]);

    const { messages } = await historyOf();

    const withFlag = (flag: 'mentionsSelf' | 'isSystem' | 'alsoInChannel') =>
      messages.filter((message) => message[flag]).map(({ ts }) => Number(ts.slice(-2)));
    expect(withFlag('mentionsSelf')).toEqual([2, 3, 4, 8, 14]);
    expect(withFlag('isSystem')).toEqual([9, 10]);
    expect(withFlag('alsoInChannel')).toEqual([11]);
    expect(messages.map(({ ts }) => ts)).not.toContain(slackTs(12));
    expect(messages.find(({ ts }) => ts === slackTs(11))?.threadTs).toBe(slackTs(1));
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

    const { messages, incomplete } = await historyOf();

    expect(incomplete).toBe(true);
    expect(messages.map(({ authorName }) => authorName)).toEqual([
      'Robot',
      'Olívia',
      null,
      'Alica',
    ]);
    expect(messages[2]?.text).toBe('@U404 v #verejny');
  });

  it.each([
    { edited: {} },
    { edited: { ts: 5 } },
    { reply_count: 'veľa', latest_reply: 7, subscribed: 'áno', last_read: {} },
    { blocks: 'text', attachments: {}, files: 'x', reactions: 1 },
    { bot_profile: 'robot', icons: [], username: 3, bot_id: {} },
    { subtype: 1, hidden: 'nie', type: null, parent_user_id: 4 },
  ])('keeps a message with broken optional details %#', async (extra) => {
    stub.messages.set('C1', [slackMessage(1, extra)]);

    const page = await historyOf();

    expect(page.incomplete).toBe(false);
    expect(page.messages).toMatchObject([
      { ts: slackTs(1), text: 'Správa 1', authorName: 'Alica', editedAt: null, replyCount: 0 },
    ]);
  });

  it('keeps a file with broken optional details', async () => {
    const file = { id: 'F1', name: 'a.png', size: 'veľký', permalink: 1, is_external: 'nie' };
    stub.messages.set('C1', [slackMessage(1, { files: [file] })]);

    const [message] = (await historyOf()).messages;

    expect(message?.files).toMatchObject([{ id: 'F1', name: 'a.png', sizeBytes: 0 }]);
  });

  it.each([{ ts: 'nonsense' }, { thread_ts: 'nonsense' }])(
    'reports a page whose message has no readable place %#',
    async (extra) => {
      const unreadable = { ...slackMessage(2), ...extra };
      stub.failNext('conversations.history', {
        status: 200,
        body: { ok: true, messages: [slackMessage(3), unreadable, slackMessage(1)] },
      });

      const page = await historyOf();

      expect(page.incomplete).toBe(true);
      expect(page.messages.map(({ ts }) => ts)).toEqual([slackTs(1), slackTs(3)]);
    },
  );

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

    const { messages, incomplete } = await providerFor(stub).replies(accessOf(stub), {
      externalId: 'C1',
      threadTs: slackTs(1),
      oldest: null,
      cursor: null,
      limit: 100,
    });

    expect(incomplete).toBe(false);
    expect(messages.map(({ ts, threadTs }) => [ts, threadTs])).toEqual([
      [slackTs(1), null],
      [slackTs(2), slackTs(1)],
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
