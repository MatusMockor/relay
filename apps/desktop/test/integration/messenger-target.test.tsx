// @vitest-environment jsdom
import './support/node-network-globals';
import type { ChatConversationId, ChatTs } from '@relay/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MARK_MS,
  MISSING_MESSAGE,
} from '../../src/renderer/src/features/messenger/list/use-target-message';
import { requestConversation } from '../../src/renderer/src/features/messenger/state/conversation-request-store';
import { useToastStore } from '../../src/renderer/src/state/toast-store';
import { setListViewport } from '../../src/renderer/test/support/list-geometry';
import {
  click,
  composer,
  messageFeed,
  messageRow,
  pressIn,
  renderMessenger,
  resetMessenger,
  typeInto,
} from '../../src/renderer/test/support/messenger';
import { places, type SlackDesktop, startSlackDesktop } from './support/slack-desktop';
import { entryText, GENERAL, LONG, LONG_COUNT, TEXTS } from './support/slack-seed';

const NEWEST = entryText(LONG_COUNT);

const openAt = (
  conversationId: ChatConversationId,
  messageTs: ChatTs,
  threadTs: ChatTs | null = null,
): void => {
  act(() => {
    requestConversation({ conversationId, threadTs, messageTs });
  });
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
  let slack: SlackDesktop;

  const openLongAt = async (number: number): Promise<HTMLElement> => {
    setListViewport(600);
    renderMessenger({ client: slack.client, conversationId: places.long });
    await rowWith(NEWEST);
    openAt(places.long, slack.tsOf(LONG, entryText(number)));
    return rowWith(entryText(number));
  };

  beforeEach(async () => {
    resetMessenger();
    slack = await startSlackDesktop();
  });
  afterEach(async () => {
    vi.useRealTimers();
    resetMessenger();
    await slack.close();
  });

  it('focuses a loaded message and marks it only for a moment', async () => {
    renderMessenger({ client: slack.client, conversationId: places.general });
    await messageFeed();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    openAt(places.general, slack.tsOf(GENERAL, TEXTS.root));

    const row = await messageRow(TEXTS.root);
    expect(row.classList.contains('marked')).toBe(true);
    expect(document.activeElement).toBe(row);
    act(() => {
      vi.advanceTimersByTime(MARK_MS);
    });
    expect(marked()).toEqual([]);
    expect(document.activeElement).toBe(row);
  });

  it('loads the surroundings of a message older than the loaded history', async () => {
    const row = await openLongAt(40);
    await waitFor(() => {
      expect(marked()).toHaveLength(1);
    });
    expect(row.classList.contains('marked')).toBe(true);
    expect(within(await messageFeed()).queryByText(NEWEST)).toBeNull();
  });

  it('keeps the found message in the middle when older messages load above it', async () => {
    await openLongAt(120);
    await rowWith(entryText(118));

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    const slot = (await rowWith(entryText(120))).closest<HTMLElement>('.cm-slot');
    const list = slot?.closest('.cm-list');
    const top = Number.parseFloat(slot?.style.top ?? 'NaN') - (list?.scrollTop ?? Number.NaN);
    expect(top).toBeGreaterThan(150);
    expect(top).toBeLessThan(450);
  });

  it('returns from the old place to the newest messages', async () => {
    await openLongAt(40);
    click(await screen.findByRole('button', { name: /Na najnovšie/ }));
    expect(await rowWith(NEWEST)).toBeDefined();
    expect(within(await messageFeed()).queryByText(entryText(40))).toBeNull();
  });

  it('opens a reply in its thread and marks it there', async () => {
    renderMessenger({ client: slack.client, conversationId: places.general });
    await messageFeed();
    openAt(places.general, slack.tsOf(GENERAL, TEXTS.reply), slack.tsOf(GENERAL, TEXTS.root));

    const row = await messageRow(TEXTS.reply, 'Správy vo vlákne');
    await waitFor(() => {
      expect(row.classList.contains('marked')).toBe(true);
    });
    expect(marked()).toHaveLength(1);
    expect(document.activeElement).toBe(row);
  });

  it('says when the message no longer exists', async () => {
    const gone = slack.tsOf(LONG, entryText(40));
    slack.acme.messages.set(
      LONG,
      (slack.acme.messages.get(LONG) ?? []).filter(({ ts }) => ts !== gone),
    );
    setListViewport(600);
    renderMessenger({ client: slack.client, conversationId: places.long });
    await rowWith(NEWEST);
    openAt(places.long, gone);

    await waitFor(() => {
      expect(JSON.stringify(useToastStore.getState())).toContain(MISSING_MESSAGE);
    });
    expect(marked()).toEqual([]);
  });

  it('goes back to the newest messages after an own message', async () => {
    await openLongAt(40);
    typeInto(composer(), 'Vraciam sa k tomu.');
    pressIn(composer(), 'Enter');
    expect(await rowWith('Vraciam sa k tomu.')).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByText(entryText(40))).toBeNull();
    });
  });
});
