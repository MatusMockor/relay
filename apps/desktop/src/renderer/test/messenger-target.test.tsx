// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { demoChatIds } from '@relay/client/demo';
import type { ChatMessage, ChatTs } from '@relay/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MARK_MS, MISSING_MESSAGE } from '../src/features/messenger/list/use-target-message';
import { requestConversation } from '../src/features/messenger/state/conversation-request-store';
import { useToastStore } from '../src/state/toast-store';
import { chatMessage } from './support/chat-messages';
import { setListViewport } from './support/list-geometry';
import {
  click,
  composer,
  messageFeed,
  messageRow,
  MESSENGER_NOW,
  messengerClient,
  pagedMessages,
  pressIn,
  renderMessenger,
  resetMessenger,
  typeInto,
} from './support/messenger';

const DAY_MINUTES = 24 * 60;

const history = (count: number): readonly ChatMessage[] =>
  Array.from({ length: count }, (_item, index) => {
    const sentAt = new Date(MESSENGER_NOW.getTime() - (count - index) * DAY_MINUTES * 60_000);
    return chatMessage(sentAt, { text: `Zápis číslo ${String(index + 1)}.` });
  });

const textOf = (number: number): string => `Zápis číslo ${String(number)}.`;

const longClient = (
  messages: readonly ChatMessage[],
  demo: ChatClient = messengerClient(),
): ChatClient => ({
  ...demo,
  ...pagedMessages(messages),
  listMessagesAround: ({ ts, limit }) => {
    const older = messages.filter((message) => message.ts <= ts);
    const newer = messages.slice(older.length);
    const shown = [...older.slice(-limit), ...newer.slice(0, limit)];
    return Promise.resolve({
      messages: shown,
      nextBefore: older.length > limit ? (shown[0]?.ts ?? null) : null,
      hasNewer: newer.length > limit,
    });
  },
});

const openAt = (messageTs: ChatTs, threadTs: ChatTs | null = null): void => {
  act(() => {
    requestConversation({ conversationId: demoChatIds.general, threadTs, messageTs });
  });
};

const tsOf = (messages: readonly ChatMessage[], number: number): ChatTs => {
  const ts = messages[number - 1]?.ts;
  expect(ts).toBeDefined();
  return ts ?? '';
};

const demoMessage = async (client: ChatClient, text: string): Promise<ChatMessage | undefined> => {
  const { messages } = await client.listMessages({
    conversationId: demoChatIds.general,
    before: null,
    limit: 50,
  });
  return messages.find((message) => message.text.includes(text));
};

const rowWith = async (text: string): Promise<HTMLElement> => {
  const row = (await screen.findByText(text, { selector: 'article *' })).closest<HTMLElement>(
    'article',
  );
  expect(row).not.toBeNull();
  return row ?? document.body;
};

const marked = (): string[] =>
  [...document.querySelectorAll('.cm.marked')].map((row) => row.textContent);

describe('opening a conversation at a message', () => {
  beforeEach(resetMessenger);
  afterEach(() => {
    vi.useRealTimers();
    resetMessenger();
  });

  it('focuses a loaded message and marks it only for a moment', async () => {
    const client = messengerClient();
    const message = await demoMessage(client, 'Zákazník schválil nový košík');
    renderMessenger({ client });
    await messageFeed();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    openAt(message?.ts ?? '');

    const row = await messageRow('Zákazník schválil nový košík');
    expect(row.classList.contains('marked')).toBe(true);
    expect(document.activeElement).toBe(row);
    act(() => {
      vi.advanceTimersByTime(MARK_MS);
    });
    expect(marked()).toEqual([]);
    expect(document.activeElement).toBe(row);
  });

  it('loads the surroundings of a message older than the loaded history', async () => {
    setListViewport(600);
    const messages = history(400);
    renderMessenger({ client: longClient(messages) });
    await rowWith(textOf(400));
    openAt(tsOf(messages, 40));

    const row = await rowWith(textOf(40));
    await waitFor(() => {
      expect(marked()).toHaveLength(1);
    });
    expect(row.classList.contains('marked')).toBe(true);
    expect(within(await messageFeed()).queryByText(textOf(400))).toBeNull();
  });

  it('keeps the found message in the middle when older messages load above it', async () => {
    setListViewport(600);
    const messages = history(400);
    renderMessenger({ client: longClient(messages) });
    await rowWith(textOf(400));
    openAt(tsOf(messages, 120));
    await rowWith(textOf(120));
    await rowWith(textOf(118));

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    const slot = (await rowWith(textOf(120))).closest<HTMLElement>('.cm-slot');
    const list = slot?.closest('.cm-list');
    const top = Number.parseFloat(slot?.style.top ?? 'NaN') - (list?.scrollTop ?? Number.NaN);
    expect(top).toBeGreaterThan(150);
    expect(top).toBeLessThan(450);
  });

  it('returns from the old place to the newest messages', async () => {
    setListViewport(600);
    const messages = history(400);
    renderMessenger({ client: longClient(messages) });
    await rowWith(textOf(400));
    openAt(tsOf(messages, 40));
    await rowWith(textOf(40));

    click(await screen.findByRole('button', { name: /Na najnovšie/ }));
    expect(await rowWith(textOf(400))).toBeDefined();
    expect(within(await messageFeed()).queryByText(textOf(40))).toBeNull();
  });

  it('opens a reply in its thread and marks it there', async () => {
    const client = messengerClient();
    const root = await demoMessage(client, 'Zákazník schválil nový košík');
    const replies = await client.getThread({
      conversationId: demoChatIds.general,
      threadTs: root?.ts ?? '',
    });
    const reply = replies.find(({ text }) => text.startsWith('Ideálne budúci pondelok'));
    renderMessenger({ client });
    await messageFeed();
    openAt(reply?.ts ?? '', root?.ts ?? '');

    const row = await messageRow('Ideálne budúci pondelok', 'Správy vo vlákne');
    await waitFor(() => {
      expect(row.classList.contains('marked')).toBe(true);
    });
    expect(marked()).toHaveLength(1);
    expect(document.activeElement).toBe(row);
  });

  it('says when the message no longer exists', async () => {
    const messages = history(60);
    const ts = tsOf(messages, 30);
    renderMessenger({ client: longClient(messages.filter((message) => message.ts !== ts)) });
    await rowWith(textOf(60));
    openAt(ts);

    await waitFor(() => {
      expect(JSON.stringify(useToastStore.getState())).toContain(MISSING_MESSAGE);
    });
    expect(marked()).toEqual([]);
  });

  it('goes back to the newest messages after an own message', async () => {
    setListViewport(600);
    const messages = [...history(400)];
    const demo = messengerClient();
    renderMessenger({
      client: {
        ...longClient(messages, demo),
        sendMessage: (input) => {
          messages.push(chatMessage(MESSENGER_NOW, { text: input.text, isOwn: true }));
          return demo.sendMessage(input);
        },
      },
    });
    await rowWith(textOf(400));
    openAt(tsOf(messages, 40));
    await rowWith(textOf(40));

    typeInto(composer(), 'Vraciam sa k tomu.');
    pressIn(composer(), 'Enter');
    expect(await rowWith('Vraciam sa k tomu.')).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByText(textOf(40))).toBeNull();
    });
  });
});
