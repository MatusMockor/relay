// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { demoChatIds } from '@relay/client/demo';
import type { ChatEvent, ChatMessage, MarkChatReadInput } from '@relay/shared';
import { pushLayer } from '@relay/ui';
import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chatMessage } from './support/chat-messages';
import { setListViewport } from './support/list-geometry';
import {
  click,
  messageFeed,
  messageRow,
  MESSENGER_NOW,
  messengerClient,
  pagedMessages,
  renderMessenger,
  resetMessenger,
} from './support/messenger';

let focused = true;

const setFocused = (value: boolean): void => {
  focused = value;
  act(() => {
    window.dispatchEvent(new Event(value ? 'focus' : 'blur'));
  });
};

const pass = async (ms: number): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  });
};

const recording = (
  overrides: Partial<ChatClient> = {},
  options: Parameters<typeof messengerClient>[1] = {},
) => {
  const demo = messengerClient(overrides, options);
  const marks: MarkChatReadInput[] = [];
  const client: ChatClient = {
    ...demo,
    markRead: (input) => {
      marks.push(input);
      return overrides.markRead?.(input) ?? demo.markRead(input);
    },
  };
  return { client, marks };
};

const newestOf = async (client: ChatClient): Promise<MarkChatReadInput> => {
  const conversationId = demoChatIds.general;
  const { messages } = await client.listMessages({ conversationId, before: null, limit: 50 });
  return { conversationId, ts: messages.at(-1)?.ts ?? '' };
};

const minutesAgo = (minutes: number) => new Date(MESSENGER_NOW.getTime() - minutes * 60_000);

const numbered = (count: number, patch: Partial<ChatMessage> = {}) =>
  Array.from({ length: count }, (_item, index) =>
    chatMessage(minutesAgo(count - index), {
      text: `Správa číslo ${String(index + 1)}.`,
      ...patch,
    }),
  );

const unreadLine = async () =>
  within(await messageFeed()).queryByRole('separator', { name: 'Nové správy' });

describe('marking a conversation as read', () => {
  beforeEach(() => {
    resetMessenger();
    focused = true;
    vi.spyOn(document, 'hasFocus').mockImplementation(() => focused);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetMessenger();
  });

  it('happens once after the newest message was visible for a second', async () => {
    const { client, marks } = recording();
    renderMessenger({ client });
    await messageRow('Podrobnosti sú');
    await pass(600);
    expect(marks).toEqual([]);

    await pass(700);
    expect(marks).toEqual([await newestOf(client)]);
    expect(await unreadLine()).not.toBeNull();

    setFocused(false);
    setFocused(true);
    await pass(1_200);
    expect(marks).toHaveLength(1);
  });

  it('waits for an active window', async () => {
    focused = false;
    const { client, marks } = recording();
    renderMessenger({ client });
    await messageRow('Podrobnosti sú');
    await pass(1_200);
    expect(marks).toEqual([]);

    setFocused(true);
    await pass(500);
    setFocused(false);
    await pass(700);
    expect(marks).toEqual([]);

    setFocused(true);
    await pass(1_200);
    expect(marks).toHaveLength(1);
  });

  it('waits until a dialog over the conversation closes', async () => {
    const { client, marks } = recording();
    const close = pushLayer(() => undefined);
    renderMessenger({ client });
    await messageRow('Podrobnosti sú');
    await pass(1_200);
    expect(marks).toEqual([]);

    act(close);
    await pass(1_200);
    expect(marks).toHaveLength(1);
  });

  it('waits until the reader reaches the end of the list', async () => {
    setListViewport(600);
    const { client, marks } = recording(pagedMessages(numbered(45)));
    renderMessenger({ client });
    await messageFeed();
    await pass(1_200);
    expect(marks).toEqual([]);

    click(await screen.findByRole('button', { name: 'Na najnovšie' }));
    await pass(1_300);
    expect(marks).toEqual([await newestOf(client)]);
  });

  it('follows a message that arrives while reading and keeps the line', async () => {
    const demo = messengerClient();
    const listeners: ((event: ChatEvent) => void)[] = [];
    const arrived: ChatMessage[] = [];
    const { client, marks } = recording({
      listMessages: async (input) => {
        const page = await demo.listMessages(input);
        return { ...page, messages: [...page.messages, ...arrived] };
      },
      subscribe: (listener) => {
        listeners.push(listener);
        return demo.subscribe(listener);
      },
    });
    renderMessenger({ client });
    await messageRow('Podrobnosti sú');
    await pass(1_200);
    expect(marks).toHaveLength(1);

    const fresh = chatMessage(MESSENGER_NOW, { text: 'Čerstvá správa', ts: '1999999999.000001' });
    arrived.push(fresh);
    act(() => {
      listeners.forEach((listener) => {
        listener({
          type: 'messages.changed',
          conversationId: demoChatIds.general,
          threadTs: null,
        });
      });
    });
    await messageRow('Čerstvá správa');
    expect(marks).toHaveLength(1);
    await pass(1_300);

    expect(marks.map((mark) => mark.ts)).toEqual([marks[0]?.ts, fresh.ts]);
    expect(await unreadLine()).not.toBeNull();
  });

  it('sends nothing on a read-only connection', async () => {
    const { client, marks } = recording({}, { readOnly: true });
    renderMessenger({ client });
    await messageRow('Podrobnosti sú');
    await pass(1_200);

    expect(marks).toEqual([]);
  });

  it('sends nothing when only system events are new', async () => {
    const { client, marks } = recording(pagedMessages(numbered(2, { isSystem: true })));
    renderMessenger({ client });
    await messageRow('Správa číslo 2.');
    await pass(1_200);

    expect(marks).toEqual([]);
    expect(await unreadLine()).toBeNull();
  });

  it('does not repeat a failed request for the same message', async () => {
    const { client, marks } = recording({ markRead: () => Promise.reject(new Error('spadlo')) });
    renderMessenger({ client });
    await messageRow('Podrobnosti sú');
    await pass(2_500);

    expect(marks).toHaveLength(1);
  });
});
