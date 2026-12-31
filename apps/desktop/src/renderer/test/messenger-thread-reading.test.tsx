// @vitest-environment jsdom
import { createDemoChatClient, DEMO_SELF, demoChatIds } from '@relay/client/demo';
import type { ChatEvent } from '@relay/shared';
import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestConversation } from '../src/features/messenger/state/conversation-request-store';
import { setListViewport } from './support/list-geometry';
import {
  click,
  messageFeed,
  messageRow,
  MESSENGER_NOW,
  renderMessenger,
  resetMessenger,
} from './support/messenger';
import { ROOT_TEXT, workspaceWith } from './support/thread-workspace';

const THREAD_FEED = 'Správy vo vlákne';
const LUCIA = 'U01LUCIA';
const REPLIES = 44;
const MENTION = 25;
const conversationId = demoChatIds.general;

const replyText = (number: number): string => `Odpoveď číslo ${String(number)}.`;

const workspace = workspaceWith({
  externalId: 'C01GENERAL',
  kind: 'channel',
  name: 'vseobecne',
  messages: [
    {
      minutesAgo: REPLIES + 1,
      author: DEMO_SELF,
      text: ROOT_TEXT,
      replies: Array.from({ length: REPLIES }, (_item, index) => ({
        minutesAgo: REPLIES - index,
        author: LUCIA,
        text:
          index + 1 === MENTION ? `${replyText(MENTION)} <@${DEMO_SELF}>` : replyText(index + 1),
      })),
    },
  ],
});

const pass = async (ms: number): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  });
};

const openAt = async (reply: number | null) => {
  const client = createDemoChatClient({ now: () => MESSENGER_NOW, workspaces: [workspace] });
  const page = await client.listMessages({ conversationId, before: null, limit: 50 });
  const threadTs = page.messages[0]?.ts ?? '';
  const thread = await client.getThread({ conversationId, threadTs });
  const messageTs = reply === null ? null : (thread[reply]?.ts ?? null);
  const changes: ChatEvent[] = [];
  client.subscribe((event) => {
    changes.push(event);
  });
  requestConversation({ conversationId, threadTs, messageTs });
  renderMessenger({ client });
  await messageFeed(THREAD_FEED);
  const waiting = async (): Promise<readonly string[]> =>
    (await client.listAttention()).map(({ message }) => message.text);
  return { changes, waiting };
};

const READ_ONCE = [{ type: 'conversation.changed', conversationId }];

const expectUnread = async ({ changes, waiting }: Awaited<ReturnType<typeof openAt>>) => {
  expect(changes).toEqual([]);
  const texts = await waiting();
  expect(texts).toHaveLength(1);
  expect(texts[0]).toContain(replyText(MENTION));
};

const expectRead = async ({ changes, waiting }: Awaited<ReturnType<typeof openAt>>) => {
  expect(changes).toEqual(READ_ONCE);
  expect(await waiting()).toEqual([]);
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
    const opened = await openAt(5);
    await messageRow(replyText(5), THREAD_FEED);
    await pass(1_300);
    await expectUnread(opened);

    const pane = screen.getByRole('complementary', { name: 'Vlákno' });
    click(within(pane).getByRole('button', { name: 'Na najnovšie' }));
    await messageRow(replyText(REPLIES), THREAD_FEED);
    await pass(1_300);
    await expectRead(opened);
  });

  it('marks the newest reply of a thread opened at its end', async () => {
    const opened = await openAt(null);
    await pass(1_300);

    await expectRead(opened);
  });

  it('stops when the reader scrolls up before the delay ends', async () => {
    const opened = await openAt(null);
    const list = (await messageFeed(THREAD_FEED)).parentElement;
    act(() => {
      list?.scrollTo({ top: 0 });
    });
    await pass(1_300);

    await expectUnread(opened);
  });
});
