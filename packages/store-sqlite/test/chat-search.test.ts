import type { ChatConversationId } from '@relay/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildMessage,
  type ChatTestStore,
  CONNECTION,
  createChatTestStore,
  FOREIGN,
  GENERAL,
  messageIdAt,
  OTHER_CONNECTION,
  storeMessages,
  tsAt,
} from './support/chat-fixtures';

describe('chat full-text search', () => {
  let store: ChatTestStore;

  const idsFor = async (
    text: string,
    connectionIds = [CONNECTION, OTHER_CONNECTION],
    limit = 10,
    conversationId: ChatConversationId | null = null,
  ): Promise<string[]> => {
    const query = { text, connectionIds, conversationId, limit };
    return (await store.chat.messages.search(query)).map(({ id }) => id);
  };

  beforeEach(async () => {
    store = await createChatTestStore();
    await storeMessages(store.chat, [
      buildMessage(1, { text: 'Žltučký kôň vo výrobe' }),
      buildMessage(2, { text: 'Nasadenie zajtra', authorName: 'Ľubomír Šťastný' }),
      buildMessage(3, { text: 'Kôň v odpovedi', threadTs: tsAt(1) }),
    ]);
    await storeMessages(
      store.chat,
      [buildMessage(4, { conversationId: FOREIGN, text: 'Cudzí kôň' })],
      FOREIGN,
    );
  });

  afterEach(() => {
    store.database.close();
  });

  it('ignores diacritics and case, matches prefixes and returns the newest first', async () => {
    expect(await idsFor('KON')).toEqual([messageIdAt(4, FOREIGN), messageIdAt(3), messageIdAt(1)]);
    expect(await idsFor('zltuc kon')).toEqual([messageIdAt(1)]);
    expect(await idsFor('stastny')).toEqual([messageIdAt(2)]);
    expect(await idsFor('kon', undefined, 1)).toEqual([messageIdAt(4, FOREIGN)]);
  });

  it('searches only the given connections', async () => {
    expect(await idsFor('kon', [CONNECTION])).toEqual([messageIdAt(3), messageIdAt(1)]);
    expect(await idsFor('kon', [])).toEqual([]);
  });

  it('searches one conversation', async () => {
    const all = [CONNECTION, OTHER_CONNECTION];

    expect(await idsFor('kon', all, 10, FOREIGN)).toEqual([messageIdAt(4, FOREIGN)]);
    expect(await idsFor('kon', all, 1, GENERAL)).toEqual([messageIdAt(3)]);
    expect(await idsFor('kon', [CONNECTION], 10, FOREIGN)).toEqual([]);
  });

  it('treats FTS syntax as plain text', async () => {
    expect(await idsFor('"kon" OR *')).toEqual([]);
    expect(await idsFor('body:kon')).toEqual([]);
    expect(await idsFor('- " *')).toEqual([]);
    expect(await idsFor('zltucky\u0000kon')).toEqual([messageIdAt(1)]);
    expect(await idsFor('\u0000')).toEqual([]);
  });

  it('follows edits and deletions', async () => {
    await storeMessages(store.chat, [buildMessage(1, { text: 'Čerešne' })]);
    await storeMessages(store.chat, [
      buildMessage(1, {
        text: 'Čerešne',
        reactions: [{ name: 'tada', count: 1, mine: false, memberIds: ['U2'] }],
      }),
    ]);
    await store.chat.messages.delete(messageIdAt(3));

    expect(await idsFor('kon', [CONNECTION])).toEqual([]);
    expect(await idsFor('ceresne')).toEqual([messageIdAt(1)]);
  });
});
