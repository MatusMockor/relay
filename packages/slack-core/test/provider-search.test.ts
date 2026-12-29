import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import { ChatRateLimitedError, type ChatSearchPlace } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_SEARCH_PAGES } from '../src/messages/slack-message-searcher';
import { accessOf, channel, providerFor, slackMessage, slackTs, slackUser } from './support/slack';

const GENERAL = { externalId: 'C1', name: 'general', memberId: null };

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

    const { hits, hasMore } = await providerFor(stub).search(accessOf(stub), {
      query: 'tu',
      within: null,
      limit: 20,
    });

    expect(hasMore).toBe(false);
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
    const queryFor = async (within: ChatSearchPlace) => {
      await provider.search(accessOf(stub), { query: 'faktúra', within, limit: 20 });
      return stub.requestsTo('search.messages').at(-1)?.params.query;
    };

    expect(await queryFor({ ...GENERAL, kind: 'channel' })).toBe('faktúra in:general');
    expect(await queryFor({ ...GENERAL, kind: 'privateChannel' })).toBe('faktúra in:general');
    expect(await queryFor({ ...GENERAL, kind: 'direct', memberId: 'U1ALICE' })).toBe(
      'faktúra in:<@U1ALICE>',
    );
    expect(await queryFor({ ...GENERAL, kind: 'group' })).toBe('faktúra');
  });

  it('leaves ordinary words to Slack and takes its syntax literally', async () => {
    const provider = providerFor(stub);
    const queryFor = async (query: string) => {
      await provider.search(accessOf(stub), { query, within: null, limit: 20 });
      return stub.requestsTo('search.messages').at(-1)?.params.query;
    };

    expect(await queryFor('Faktúra za e-shop v1.2')).toBe('Faktúra za e-shop v1.2');
    expect(await queryFor('before:2026-01-01 faktúra')).toBe('"before:2026-01-01" faktúra');
    expect(await queryFor('faktúra -záloha')).toBe('faktúra "-záloha"');
    expect(await queryFor('in:general from:<@U1ALICE> fakt*')).toBe(
      '"in:general" "from:<@U1ALICE>" "fakt*"',
    );
    expect(await queryFor('"nová faktúra')).toBe('nová faktúra');
    expect(await queryFor('„nová“ "faktúra" - "')).toBe('nová faktúra');
  });

  it('finds a message that contains the syntax of Slack', async () => {
    stub.messages.set('C1', [
      slackMessage(1, { text: 'Filter before:2026 nefunguje' }),
      slackMessage(2, { text: 'Prepni -verbose a in:general' }),
      slackMessage(3, { text: 'Iná správa' }),
    ]);
    const textsFor = async (query: string, within: ChatSearchPlace | null = null) => {
      const request = { query, within, limit: 20 };
      const { hits } = await providerFor(stub).search(accessOf(stub), request);
      return hits.map(({ text }) => text);
    };

    expect(await textsFor('before:2026')).toEqual(['Filter before:2026 nefunguje']);
    expect(await textsFor('-verbose')).toEqual(['Prepni -verbose a in:general']);
    expect(await textsFor('in:general', { ...GENERAL, kind: 'channel' })).toEqual([
      'Prepni -verbose a in:general',
    ]);
  });

  it('asks for nothing when there is no word to search', async () => {
    const request = { query: '- " *', within: null, limit: 20 };

    expect(await providerFor(stub).search(accessOf(stub), request)).toEqual({
      hits: [],
      hasMore: false,
    });
    expect(stub.requestsTo('search.messages')).toEqual([]);
  });

  describe('in a group conversation', () => {
    const GROUP: ChatSearchPlace = {
      externalId: 'G1',
      name: 'mpdm-alica--bob-1',
      memberId: null,
      kind: 'group',
    };

    const fill = (channelMessages: number) => {
      stub.conversations.push({ id: 'G1', name: GROUP.name, is_mpim: true });
      stub.messages.set('G1', [slackMessage(1, { text: 'faktúra v skupine' })]);
      stub.messages.set(
        'C1',
        Array.from({ length: channelMessages }, (_, index) =>
          slackMessage(index + 2, { text: `faktúra ${String(index)}` }),
        ),
      );
    };

    const search = () =>
      providerFor(stub).search(accessOf(stub), { query: 'faktúra', within: GROUP, limit: 20 });

    it('reads further pages until it finds the older matches', async () => {
      fill(250);

      const { hits, hasMore } = await search();

      expect(hits.map(({ text }) => text)).toEqual(['faktúra v skupine']);
      expect(hasMore).toBe(false);
      expect(stub.requestsTo('search.messages').map(({ params }) => params.page)).toEqual([
        '1',
        '2',
        '3',
      ]);
    });

    it('stops after a few pages and says that there is more', async () => {
      fill(MAX_SEARCH_PAGES * 100);

      expect(await search()).toEqual({ hits: [], hasMore: true });
      expect(stub.requestsTo('search.messages')).toHaveLength(MAX_SEARCH_PAGES);
    });

    it('keeps what it found when a further page fails', async () => {
      const match = { channel: { id: 'G1' }, ts: slackTs(400), text: 'nová faktúra v skupine' };
      const messages = { matches: [match], paging: { pages: 3 } };
      stub.failNext('search.messages', { status: 200, body: { ok: true, messages } });
      stub.failNext('search.messages', { status: 429, headers: { 'retry-after': '30' } });

      const { hits, hasMore } = await search();

      expect(hits.map(({ text }) => text)).toEqual(['nová faktúra v skupine']);
      expect(hasMore).toBe(true);
    });
  });

  it('reports a limited search at once instead of waiting', async () => {
    stub.failNext('search.messages', { status: 429, headers: { 'retry-after': '30' } });

    await expect(
      providerFor(stub).search(accessOf(stub), { query: 'tu', within: null, limit: 20 }),
    ).rejects.toBeInstanceOf(ChatRateLimitedError);
    expect(stub.requestsTo('search.messages')).toHaveLength(1);
  });
});
