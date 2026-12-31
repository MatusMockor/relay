// @vitest-environment jsdom
import { type ChatClient, MailClientError } from '@relay/client';
import { demoChatIds } from '@relay/client/demo';
import type { ChatMessage } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi } from '../src/state/ui-store';
import { chatMessage, paragraph } from './support/chat-messages';
import { CHAT_MESSAGE_HEIGHT, setListViewport } from './support/list-geometry';
import {
  click,
  messageFeed,
  messageRow,
  MESSENGER_NOW,
  messengerClient,
  pagedMessages,
  pressIn,
  renderMessenger,
  resetMessenger,
} from './support/messenger';

const minutesAgo = (minutes: number) => new Date(MESSENGER_NOW.getTime() - minutes * 60_000);

const numbered = (count: number) =>
  Array.from({ length: count }, (_item, index) =>
    chatMessage(minutesAgo((count - index) * 6), { text: `Správa číslo ${String(index + 1)}.` }),
  );

const readClient = (messages: readonly ChatMessage[]): ChatClient => {
  const demo = messengerClient();
  return {
    ...demo,
    ...pagedMessages(messages),
    listConversations: async () =>
      (await demo.listConversations()).map((conversation) => ({
        ...conversation,
        lastReadTs: null,
        unreadCount: 0,
      })),
  };
};

const listOf = (feed: HTMLElement): HTMLElement => {
  const list = feed.closest<HTMLElement>('.cm-list');
  expect(list).not.toBeNull();
  return list ?? feed;
};

const scrollTo = (list: HTMLElement, top: number) => {
  act(() => {
    list.scrollTop = top;
    fireEvent.scroll(list);
  });
};

const topOf = (feed: HTMLElement, text: string): number => {
  const slot = within(feed).getByText(text).closest<HTMLElement>('.cm-slot');
  return Number.parseFloat(slot?.style.top ?? 'NaN') - listOf(feed).scrollTop;
};

describe('conversation view', () => {
  beforeEach(resetMessenger);
  afterEach(resetMessenger);

  it('shows messages oldest first with day separators and the new messages line', async () => {
    renderMessenger();
    const feed = await messageFeed();

    const lines = within(feed)
      .getAllByRole('separator')
      .map((line) => line.getAttribute('aria-label'));
    expect(lines).toEqual(['Včera, 28. decembra', 'Dnes, 29. decembra', 'Nové správy']);
    const texts = within(feed)
      .getAllByRole('article')
      .map((row) => row.textContent);
    expect(texts[0]).toContain('Dobré ráno');
    expect(texts.at(-1)).toContain('ACME-142');
    expect(screen.getByText('Oznamy pre celý tím')).toBeDefined();
  });

  it('names the conversation and leaves the workspace to the top bar when it shows it', async () => {
    renderMessenger();
    await messageFeed();
    expect(screen.getByRole('heading', { name: '#vseobecne' })).toBeDefined();
    expect(screen.getByText('Acme Digital')).toBeDefined();
    expect(screen.getByText('Pripojené')).toBeDefined();

    act(() => {
      setUi({ folder: { kind: 'chatConversation', conversationId: demoChatIds.general } });
    });
    expect(screen.getByRole('heading', { name: '#vseobecne' })).toBeDefined();
    expect(screen.queryByText('Acme Digital')).toBeNull();
    expect(screen.getByText('Oznamy pre celý tím')).toBeDefined();
  });

  it('groups consecutive messages of one author under one name', async () => {
    renderMessenger();
    const second = await messageRow('Podrobnosti sú v tikete');

    expect(second.classList.contains('grouped')).toBe(true);
    expect(within(second).queryByText('Lucia Hrubá')).toBeNull();
  });

  it('renders formatting, lists, code and safe links', async () => {
    const { opened } = renderMessenger({ conversationId: demoChatIds.releases });
    const row = await messageRow('Pred nasadením treba:');

    expect(within(row).getAllByRole('listitem')).toHaveLength(2);
    expect(row.querySelector('pre')?.textContent).toContain('pnpm db:migrate');
    click(within(row).getByRole('link', { name: 'internej wiki' }));
    expect(opened).toEqual(['https://acme-digital.example/wiki/nasadenie']);
  });

  it('never turns an unsafe address into a link and loads a remote image only on request', async () => {
    const message = chatMessage(minutesAgo(5), {
      text: 'pozor',
      blocks: [
        {
          type: 'paragraph',
          content: [{ type: 'link', url: 'javascript:alert(1)', text: 'klik' }],
        },
        { type: 'image', url: 'https://images.example.com/a.png', alt: 'Graf' },
      ],
    });
    renderMessenger({ client: messengerClient(pagedMessages([message])) });
    const row = await messageRow('klik');

    expect(within(row).queryByRole('link')).toBeNull();
    expect(row.querySelector('img')).toBeNull();
    click(within(row).getByRole('button', { name: /Zobraziť obrázok/ }));
    expect(within(row).getByRole('img', { name: 'Graf' }).getAttribute('src')).toBe(
      'https://images.example.com/a.png',
    );
  });

  it('opens at the newest message and keeps the read position when older messages load', async () => {
    setListViewport(600);
    renderMessenger({ client: readClient(numbered(120)) });
    const feed = await messageFeed();
    await within(feed).findByText('Správa číslo 120.');
    expect(within(feed).queryByText('Správa číslo 80.')).toBeNull();

    const list = listOf(feed);
    scrollTo(list, 18 * CHAT_MESSAGE_HEIGHT);
    const anchor = within(feed)
      .getAllByText(/^Správa číslo/)
      .map((element) => element.textContent)[10];
    const text = anchor ?? '';
    const before = topOf(feed, text);
    const height = Number.parseFloat(feed.style.height);
    scrollTo(list, list.scrollTop - 8 * CHAT_MESSAGE_HEIGHT);
    await waitFor(() => {
      expect(Number.parseFloat(feed.style.height)).toBeGreaterThan(height + 1_000);
    });

    expect(topOf(feed, text)).toBeCloseTo(before + 8 * CHAT_MESSAGE_HEIGHT, 0);
    expect(within(feed).getAllByRole('article').length).toBeLessThan(60);
  });

  it('opens at the first new message when there are unread ones', async () => {
    setListViewport(600);
    renderMessenger({ client: messengerClient(pagedMessages(numbered(45))) });
    const feed = await messageFeed();

    const line = await within(feed).findByRole('separator', { name: 'Nové správy' });
    const top = Number.parseFloat(line.closest<HTMLElement>('.cm-slot')?.style.top ?? 'NaN');
    expect(top - listOf(feed).scrollTop).toBeCloseTo(18, 0);
    expect(screen.getByRole('button', { name: 'Na najnovšie' })).toBeDefined();
  });

  it('offers a way back to the newest message after scrolling up', async () => {
    setListViewport(600);
    renderMessenger({ client: readClient(numbered(45)) });
    const feed = await messageFeed();
    await within(feed).findByText('Správa číslo 45.');
    expect(screen.queryByRole('button', { name: 'Na najnovšie' })).toBeNull();

    scrollTo(listOf(feed), 400);
    click(await screen.findByRole('button', { name: 'Na najnovšie' }));

    expect(await within(feed).findByText('Správa číslo 45.')).toBeDefined();
  });

  it('explains a failed load and loads again on request', async () => {
    let calls = 0;
    renderMessenger({
      client: messengerClient({
        listMessages: () => {
          calls += 1;
          return calls === 1
            ? Promise.reject(
                new MailClientError({ code: 'provider_error', message: 'Slack neodpovedá' }),
              )
            : Promise.resolve({
                messages: [chatMessage(minutesAgo(5), { text: 'Už ide' })],
                nextBefore: null,
              });
        },
      }),
    });

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Slack neodpovedá');
    click(within(alert).getByRole('button', { name: 'Skúsiť znova' }));

    expect(await messageRow('Už ide')).toBeDefined();
  });

  it('says when a conversation is empty', async () => {
    renderMessenger({ client: messengerClient(pagedMessages([])) });

    expect(await screen.findByText('Zatiaľ tu nie sú žiadne správy')).toBeDefined();
  });

  it('moves between messages with arrows and opens the thread with Enter', async () => {
    renderMessenger();
    const last = await messageRow('Podrobnosti sú v tikete');
    expect(last.tabIndex).toBe(0);
    act(() => {
      last.focus();
    });

    pressIn(last, 'ArrowUp');
    pressIn(document.activeElement ?? document.body, 'ArrowUp');

    expect(document.activeElement).toBe(await messageRow('Zákazník schválil'));
    pressIn(document.activeElement ?? document.body, 'Enter');
    expect(await screen.findByRole('complementary', { name: 'Vlákno' })).toBeDefined();
  });

  it('hides every write control on a read-only connection', async () => {
    renderMessenger({ client: messengerClient({}, { readOnly: true }) });
    await messageRow('Zákazník schválil');

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('Pripojenie je iba na čítanie.')).toBeDefined();
    expect(screen.queryByRole('button', { name: /reakciu/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Reakcia/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Odpovedať vo vlákne' })).toBeNull();
    click(screen.getByRole('button', { name: /3 odpovede/ }));
    const pane = await screen.findByRole('complementary', { name: 'Vlákno' });
    expect(await within(pane).findByText('Super!', { exact: false })).toBeDefined();
    expect(within(pane).queryByRole('textbox')).toBeNull();
  });

  it('keeps showing stored messages while the connection is broken', async () => {
    const base = messengerClient();
    renderMessenger({
      client: {
        ...base,
        listConnections: async () =>
          (await base.listConnections()).map((connection) => ({
            ...connection,
            status: 'error' as const,
            lastError: 'Token bol odvolaný.',
          })),
      },
    });

    expect(await messageRow('Zákazník schválil')).toBeDefined();
    expect(screen.getByText('Nepripojené')).toBeDefined();
    expect(screen.getByText(/Slack nie je pripojený.*Token bol odvolaný\./)).toBeDefined();
  });

  it('puts a message without blocks on screen as plain text', async () => {
    const message = chatMessage(minutesAgo(5), { text: 'iba text', blocks: [] });
    renderMessenger({
      client: messengerClient(
        pagedMessages([message, chatMessage(minutesAgo(4), { blocks: [paragraph('druhá')] })]),
      ),
    });

    expect(await messageRow('iba text')).toBeDefined();
  });
});
