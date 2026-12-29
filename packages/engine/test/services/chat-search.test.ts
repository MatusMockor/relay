import { beforeEach, describe, expect, it } from 'vitest';
import { ChatRateLimitedError, ProviderError } from '../../src';
import type { RemoteChatSearchHit } from '../../src';
import {
  CHAT_CHANNEL_ID,
  CHAT_DIRECT_ID,
  CHAT_CONNECTION_ID,
  type ChatTestEngine,
  createChatTestEngine,
  messageIdOf,
  minutesBefore,
  remoteMessage,
  tsOf,
} from '../support/chat';

const DAY = 24 * 60;

const hitAt = (externalId: string, minutes: number): RemoteChatSearchHit => {
  const sentAt = minutesBefore(minutes);
  return {
    externalId,
    ts: tsOf(sentAt),
    threadTs: null,
    conversationName: externalId,
    authorId: 'U2',
    authorName: 'Boris',
    sentAt: sentAt.toISOString(),
    text: 'faktúra',
    permalink: null,
  };
};

describe('chat search', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
    engine.provider.messages = [
      remoteMessage(minutesBefore(5), { text: 'Faktúra v kanáli' }),
      remoteMessage(minutesBefore(4), { externalId: 'D1', text: 'Faktúra v súkromnej správe' }),
    ];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    await engine.sync.syncConversation(CHAT_DIRECT_ID);
    engine.provider.hits = [hitAt('C1', 60 * DAY), hitAt('D1', 61 * DAY)];
  });

  const search = (input: Partial<Parameters<typeof engine.services.messages.search>[0]>) =>
    engine.services.messages.search({ query: 'faktura', connectionId: null, limit: 20, ...input });

  it('answers from the store without asking the provider', async () => {
    const hits = await search({ source: 'stored' });

    expect(hits.map(({ text }) => text)).toEqual([
      'Faktúra v súkromnej správe',
      'Faktúra v kanáli',
    ]);
    expect(engine.provider.count('search')).toBe(0);
  });

  it('asks only the provider when it is told to', async () => {
    const hits = await search({ source: 'provider', connectionId: CHAT_CONNECTION_ID });

    expect(hits.map(({ messageId }) => messageId)).toEqual([
      messageIdOf(CHAT_CHANNEL_ID, tsOf(minutesBefore(60 * DAY))),
      messageIdOf(CHAT_DIRECT_ID, tsOf(minutesBefore(61 * DAY))),
    ]);
  });

  it('stays within one conversation in both places', async () => {
    const stored = await search({ source: 'stored', conversationId: CHAT_DIRECT_ID });
    const provided = await search({ source: 'provider', conversationId: CHAT_DIRECT_ID });

    expect(stored.map(({ text }) => text)).toEqual(['Faktúra v súkromnej správe']);
    expect(provided.map(({ conversationId }) => conversationId)).toEqual([CHAT_DIRECT_ID]);
    expect(engine.provider.requests('search')).toMatchObject([
      { query: 'faktura', within: { externalId: 'D1', kind: 'direct', memberId: 'U2' } },
    ]);
  });

  it('finds nothing in a conversation that is not shown', async () => {
    await engine.services.connections.update({ id: CHAT_CONNECTION_ID, showAll: false });

    expect(await search({ conversationId: CHAT_CHANNEL_ID })).toEqual([]);
    expect(engine.provider.count('search')).toBe(0);
  });

  it('says why the provider did not answer', async () => {
    engine.provider.failures.set('search', new ChatRateLimitedError('Slack spomaľuje', 1_000));
    await expect(search({ source: 'provider' })).rejects.toMatchObject({ code: 'rate_limited' });

    engine.provider.failures.set('search', new ProviderError('Výpadok'));
    await expect(search({ source: 'provider' })).rejects.toBeInstanceOf(ProviderError);
    expect(await search({ source: 'stored' })).toHaveLength(2);
  });
});
