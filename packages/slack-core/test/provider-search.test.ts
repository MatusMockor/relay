import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import { ChatRateLimitedError, type ChatSearchPlace } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { accessOf, channel, providerFor, slackTs, slackUser } from './support/slack';

describe('SlackChatProvider searching', () => {
  let stub: SlackStub;

  beforeEach(async () => {
    stub = await startSlackStub();
    stub.users.push(slackUser('U1ALICE', 'Alica'), slackUser('U2BOB', 'Bob'));
    stub.conversations.push(channel('C1', 'general'));
  });

  afterEach(async () => {
    await stub.close();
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

    const hits = await providerFor(stub).search(accessOf(stub), {
      query: 'tu',
      within: null,
      limit: 20,
    });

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

  it('narrows a search to one conversation where Slack can do it', async () => {
    const provider = providerFor(stub);
    const place = { externalId: 'C1', name: 'general', memberId: null };
    const queryFor = async (within: ChatSearchPlace) => {
      await provider.search(accessOf(stub), { query: 'faktúra', within, limit: 20 });
      return stub.requestsTo('search.messages').at(-1)?.params.query;
    };

    expect(await queryFor({ ...place, kind: 'channel' })).toBe('faktúra in:general');
    expect(await queryFor({ ...place, kind: 'privateChannel' })).toBe('faktúra in:general');
    expect(await queryFor({ ...place, kind: 'direct', memberId: 'U1ALICE' })).toBe(
      'faktúra in:<@U1ALICE>',
    );
    expect(await queryFor({ ...place, kind: 'group' })).toBe('faktúra');
  });

  it('reports a limited search at once instead of waiting', async () => {
    stub.failNext('search.messages', { status: 429, headers: { 'retry-after': '30' } });

    await expect(
      providerFor(stub).search(accessOf(stub), { query: 'tu', within: null, limit: 20 }),
    ).rejects.toBeInstanceOf(ChatRateLimitedError);
    expect(stub.requestsTo('search.messages')).toHaveLength(1);
  });
});
