import {
  chatConversationTitle,
  chatConversationUrl,
  chatEntryMatches,
  isChatUnread,
  shownChatEntries,
} from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { type ChatConversationId, ChatConversationSchema, ChatMessageSchema } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const NOW = new Date('2026-12-15T10:00:00.000Z');

const entries = async () => {
  const client = createDemoChatClient({ now: () => NOW });
  return shownChatEntries(await client.listConnections(), await client.listConversations());
};

describe('demo chat data', () => {
  it('matches the shared contract', async () => {
    const client = createDemoChatClient({ now: () => NOW });
    for (const conversation of await client.listConversations()) {
      expect(ChatConversationSchema.safeParse(conversation).success).toBe(true);
      const page = await client.listMessages({
        conversationId: conversation.id,
        before: null,
        limit: 50,
      });
      expect(page.messages.length).toBeGreaterThan(0);
      for (const message of page.messages) {
        expect(ChatMessageSchema.safeParse(message).success).toBe(true);
      }
      expect(page.messages.at(-1)?.ts).toBe(conversation.latest?.ts);
    }
  });

  it('pages older messages without gaps', async () => {
    const client = createDemoChatClient({ now: () => NOW });
    const conversationId = demoChatIds.general;
    const all = await client.listMessages({ conversationId, before: null, limit: 50 });
    const newest = await client.listMessages({ conversationId, before: null, limit: 3 });
    const older = await client.listMessages({
      conversationId,
      before: newest.nextBefore,
      limit: 3,
    });

    expect([...older.messages, ...newest.messages]).toEqual(all.messages);
    expect(older.nextBefore).toBeNull();
  });

  it('finds every word in any order within one conversation or everywhere', async () => {
    const client = createDemoChatClient({ now: () => NOW });
    const find = async (query: string, conversationId?: ChatConversationId) => {
      const place = conversationId === undefined ? {} : { conversationId };
      const request = { query, connectionId: null, limit: 20, ...place };
      return (await client.searchMessages(request)).hits;
    };
    const everywhere = await find('ZAKAZNIK kosik');
    const swapped = await find('košík zákazník');

    expect(everywhere.length).toBeGreaterThan(0);
    expect(swapped).toEqual(everywhere);
    expect(await find('kosik zakaznik', demoChatIds.random)).toEqual([]);
  });

  it('opens the history around a message', async () => {
    const client = createDemoChatClient({ now: () => NOW });
    const conversationId = demoChatIds.general;
    const { messages } = await client.listMessages({ conversationId, before: null, limit: 50 });
    const around = await client.listMessagesAround({
      conversationId,
      ts: messages[2]?.ts ?? '',
      limit: 1,
    });

    expect(around.messages).toEqual(messages.slice(2, 4));
    expect(around).toMatchObject({ nextBefore: messages[2]?.ts, hasNewer: true });
  });

  it('hides conversations that were not picked', async () => {
    const ids = (await entries()).map((entry) => entry.conversation.id);

    expect(ids).toContain(demoChatIds.web);
    expect(ids).not.toContain(demoChatIds.hiring);
  });

  it('names, links and filters conversations', async () => {
    const shown = await entries();
    const general = shown.filter((entry) => entry.conversation.id === demoChatIds.general);
    const random = shown.filter((entry) => entry.conversation.id === demoChatIds.random);

    expect(shown.map((entry) => chatConversationTitle(entry.conversation))).toEqual([
      '#vseobecne',
      '#nasadenia',
      '#vedenie',
      '#kavicka',
      'Zuzana Poláková',
      'Peter Novák, Lucia Hrubá',
      '#novy-web',
      'Katka Malíková',
    ]);
    expect(general.map(chatConversationUrl)).toEqual([
      'https://acme-digital.slack.com/archives/C01GENERAL',
    ]);
    expect(general.map((entry) => isChatUnread(entry.conversation))).toEqual([true]);
    expect(random.map((entry) => isChatUnread(entry.conversation))).toEqual([false]);
    expect(random.map((entry) => chatEntryMatches(entry, 'torticka'))).toEqual([true]);
    expect(random.map((entry) => chatEntryMatches(entry, 'faktúra'))).toEqual([false]);
  });
});
