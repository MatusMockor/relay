// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { demoChatIds } from '@relay/client/demo';
import { chatMessageId, type MarkChatThreadReadInput } from '@relay/shared';
import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestConversation } from '../src/features/messenger/state/conversation-request-store';
import { chatMessage, tsAt } from './support/chat-messages';
import { setListViewport } from './support/list-geometry';
import {
  click,
  messageFeed,
  messageRow,
  MESSENGER_NOW,
  messengerClient,
  renderMessenger,
  resetMessenger,
} from './support/messenger';

const THREAD_FEED = 'Správy vo vlákne';
const conversationId = demoChatIds.general;

const messages = Array.from({ length: 45 }, (_item, index) => {
  const sentAt = new Date(MESSENGER_NOW.getTime() - (45 - index) * 60_000);
  const ts = tsAt(sentAt);
  return chatMessage(sentAt, {
    id: chatMessageId(conversationId, ts),
    conversationId,
    ts,
    threadTs: index === 0 ? null : tsAt(new Date(MESSENGER_NOW.getTime() - 45 * 60_000)),
    replyCount: index === 0 ? 44 : 0,
    text: `Odpoveď číslo ${String(index)}.`,
  });
});
const threadTs = messages[0]?.ts ?? '';
const newest = messages.at(-1)?.ts ?? '';

const pass = async (ms: number): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  });
};

const openAt = async (messageTs: string | null) => {
  const demo = messengerClient();
  const marks: MarkChatThreadReadInput[] = [];
  const client: ChatClient = {
    ...demo,
    getThread: () => Promise.resolve(messages),
    markThreadRead: (input) => {
      marks.push(input);
      return Promise.resolve();
    },
  };
  requestConversation({ conversationId, threadTs, messageTs });
  renderMessenger({ client });
  await messageFeed(THREAD_FEED);
  return marks;
};

describe('marking a thread as read', () => {
  beforeEach(() => {
    resetMessenger();
    setListViewport(600);
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetMessenger();
  });

  it('waits on an older reply until the newest one is in view', async () => {
    const marks = await openAt(messages[5]?.ts ?? null);
    await messageRow('Odpoveď číslo 5.', THREAD_FEED);
    await pass(1_300);
    expect(marks).toEqual([]);

    const pane = screen.getByRole('complementary', { name: 'Vlákno' });
    click(within(pane).getByRole('button', { name: 'Na najnovšie' }));
    await pass(1_300);
    expect(marks).toEqual([{ conversationId, threadTs, ts: newest }]);
  });

  it('marks the newest reply of a thread opened at its end', async () => {
    const marks = await openAt(null);
    await pass(1_300);

    expect(marks).toEqual([{ conversationId, threadTs, ts: newest }]);
  });

  it('stops when the reader scrolls up before the delay ends', async () => {
    const marks = await openAt(null);
    const list = (await messageFeed(THREAD_FEED)).parentElement;
    act(() => {
      list?.scrollTo({ top: 0 });
    });
    await pass(1_300);

    expect(marks).toEqual([]);
  });
});
