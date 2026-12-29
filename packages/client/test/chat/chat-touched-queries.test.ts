import { applyChatEvent, chatKeys } from '@relay/client/react';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import type {
  ChangedChatMessage,
  ChatMessagesAround,
  ChatTs,
  SearchChatInput,
} from '@relay/shared';
import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';
import { INVALIDATION_WINDOW_MS } from '../../src/data/hooks/invalidation-batch';

const conversationId = demoChatIds.general;
const SEARCH: SearchChatInput = {
  query: 'kosik',
  connectionId: demoChatIds.acme,
  source: 'provider',
  limit: 30,
};

const STORED: SearchChatInput = { ...SEARCH, source: 'stored' };

const shifted = (ts: ChatTs | undefined, seconds: number): ChatTs =>
  `${String(Number(ts?.split('.')[0]) + seconds)}.000000`;

describe('chat queries touched by an event', () => {
  let queryClient: QueryClient;
  let page: ChatMessagesAround;

  const loadWindow = (hasNewer: boolean) => {
    queryClient.setQueryData(chatKeys.messagesAround(conversationId, page.messages[1]?.ts ?? ''), {
      pages: [{ ...page, hasNewer }],
      pageParams: [null],
    });
  };

  const announce = async (changes: ChangedChatMessage[], threadTs: ChatTs | null = null) => {
    applyChatEvent(queryClient, { type: 'messages.changed', conversationId, threadTs, changes });
    await new Promise((resolve) => setTimeout(resolve, INVALIDATION_WINDOW_MS + 10));
    const isStale = (key: readonly unknown[]) =>
      queryClient
        .getQueryCache()
        .findAll({ queryKey: key })
        .some(({ state }) => state.isInvalidated);
    return {
      window: isStale(chatKeys.historyWindows(conversationId)),
      list: isStale(chatKeys.messageList(conversationId)),
      search: isStale(chatKeys.search(SEARCH)),
      stored: isStale(chatKeys.search(STORED)),
    };
  };

  beforeEach(async () => {
    queryClient = new QueryClient();
    const client = createDemoChatClient();
    const listed = await client.listMessages({ conversationId, before: null, limit: 50 });
    page = { ...listed, messages: listed.messages.slice(0, 3), hasNewer: true };
    queryClient.setQueryData(chatKeys.messageList(conversationId), listed);
    queryClient.setQueryData(chatKeys.search(SEARCH), await client.searchMessages(SEARCH));
    queryClient.setQueryData(chatKeys.search(STORED), await client.searchMessages(STORED));
    loadWindow(true);
  });

  it('leaves an old window alone when a message arrives after it', async () => {
    const ts = shifted(page.messages.at(-1)?.ts, 600);

    expect(await announce([{ ts, kind: 'added' }])).toEqual({
      window: false,
      list: true,
      search: false,
      stored: true,
    });
  });

  it('leaves the stored results alone when only a reaction changes', async () => {
    const ts = page.messages[1]?.ts ?? '';

    expect((await announce([{ ts, kind: 'updated' }])).stored).toBe(false);
  });

  it('refreshes the window when a message in it changes', async () => {
    const ts = page.messages[1]?.ts ?? '';

    expect((await announce([{ ts, kind: 'updated' }])).window).toBe(true);
  });

  it('refreshes a window that reaches the newest message when another one arrives', async () => {
    loadWindow(false);
    const ts = shifted(page.messages.at(-1)?.ts, 600);

    expect((await announce([{ ts, kind: 'added' }])).window).toBe(true);
  });

  it('leaves the window alone when only a thread changes', async () => {
    const ts = page.messages[1]?.ts ?? '';

    expect((await announce([{ ts, kind: 'added' }], ts)).window).toBe(false);
  });

  it('asks again for results that show an edited or removed message', async () => {
    const answer = await createDemoChatClient().searchMessages(SEARCH);
    const hit = answer.hits.find((found) => found.conversationId === conversationId);
    queryClient.setQueryData(chatKeys.search(SEARCH), answer);
    const ts = hit?.ts ?? '';

    expect((await announce([{ ts, kind: 'updated' }])).search).toBe(false);
    expect((await announce([{ ts, kind: 'edited' }])).search).toBe(true);
    queryClient.setQueryData(chatKeys.search(SEARCH), answer);
    expect((await announce([{ ts, kind: 'removed' }])).search).toBe(true);
  });
});
