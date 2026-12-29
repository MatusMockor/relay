// @vitest-environment jsdom
import './support/node-network-globals';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { READ_DELAY_MS } from '../../src/renderer/src/features/messenger/read/use-read-marker';
import { requestConversation } from '../../src/renderer/src/features/messenger/state/conversation-request-store';
import {
  click,
  messageFeed,
  messageRow,
  renderMessenger,
  resetMessenger,
} from '../../src/renderer/test/support/messenger';
import { places, type SlackDesktop, startSlackDesktop } from './support/slack-desktop';
import { GENERAL, TEXTS } from './support/slack-seed';

const CHANNEL_WIDTH = 800;

const stay = (ms = READ_DELAY_MS + 300): Promise<void> =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

const placeThread = (left: number): void => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('cm-thread')
      ? new DOMRect(left, 0, CHANNEL_WIDTH, 600)
      : new DOMRect(0, 0, CHANNEL_WIDTH, 600);
  });
};

describe('reading state while visiting a found message', () => {
  let slack: SlackDesktop;
  let unread: string | null | undefined;

  const openReply = async (): Promise<void> => {
    renderMessenger({ client: slack.client, conversationId: places.general });
    act(() => {
      requestConversation({
        conversationId: places.general,
        threadTs: slack.tsOf(GENERAL, TEXTS.root),
        messageTs: slack.tsOf(GENERAL, TEXTS.reply),
      });
    });
    await messageRow(TEXTS.reply, 'Správy vo vlákne');
    await messageRow(TEXTS.last);
  };

  beforeEach(async () => {
    resetMessenger();
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    slack = await startSlackDesktop();
    unread = await slack.lastRead(places.general);
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    resetMessenger();
    await slack.close();
  });

  it('leaves the channel behind a found reply unread', async () => {
    await openReply();
    await stay();
    expect(await slack.lastRead(places.general)).toBe(unread);
  });

  it('marks the channel read once the thread is closed and its end is in view', async () => {
    await openReply();
    click(screen.getByRole('button', { name: 'Zavrieť vlákno' }));
    await stay();
    expect(await slack.lastRead(places.general)).toBe(slack.tsOf(GENERAL, TEXTS.last));
  });

  it('marks the channel read once the user turns to it beside the thread', async () => {
    await openReply();
    fireEvent.pointerDown(await messageFeed());
    await stay();
    expect(await slack.lastRead(places.general)).toBe(slack.tsOf(GENERAL, TEXTS.last));
  });

  it('never marks a channel fully covered by any thread', async () => {
    placeThread(0);
    await openReply();
    fireEvent.pointerDown(await messageFeed());
    await stay();
    expect(await slack.lastRead(places.general)).toBe(unread);
  });

  it('marks a channel that a thread leaves in view', async () => {
    placeThread(CHANNEL_WIDTH);
    await openReply();
    fireEvent.pointerDown(await messageFeed());
    await stay();
    expect(await slack.lastRead(places.general)).toBe(slack.tsOf(GENERAL, TEXTS.last));
  });
});
