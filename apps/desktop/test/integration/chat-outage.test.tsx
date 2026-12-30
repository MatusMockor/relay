// @vitest-environment jsdom
import './support/node-network-globals';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHAT_LATE_TEXT,
  CHAT_OUTAGE_TEXT,
  OFFLINE_HOLD_MS,
} from '../../src/renderer/src/features/sources/use-chat-outage';
import { chatConversationFolder, chatWorkspaceFolder } from '../../src/renderer/src/state/folders';
import { messageFeed, resetMessenger } from '../../src/renderer/test/support/messenger';
import { advance, setOnline } from '../../src/renderer/test/support/search-palette';
import { SLACK_HELLO_TIMEOUT_MS } from '../main/support/stub-slack';
import { openChatApp } from './support/chat-search';
import { ACME_ID, places, type SlackDesktop, startSlackDesktop } from './support/slack-desktop';

const LATE_AFTER_MS = 20_000;
const GENERAL = chatConversationFolder(places.general);
const WORKSPACE = chatWorkspaceFolder(ACME_ID);

const shown = (text = CHAT_OUTAGE_TEXT): number =>
  screen.queryAllByRole('status').filter((status) => status.textContent === text).length;

const workspaceTitles = (): string[] =>
  screen
    .getAllByRole('button', { name: /^(Acme Digital|Štúdio Severka)/ })
    .map((folder) => folder.title);

describe('Slack outage', () => {
  let slack: SlackDesktop;

  const cutOff = (): void => {
    slack.door.reachable = false;
    slack.acme.socket.dropConnections();
  };

  const accepted = (count: number): Promise<void> =>
    waitFor(() => {
      expect(slack.acme.socket.acceptedCount).toBeGreaterThanOrEqual(count);
    });

  const blockLiveConnection = async (): Promise<void> => {
    const { socket } = slack.acme;
    const before = socket.acceptedCount;
    socket.sendsHello = false;
    socket.dropConnections();
    await accepted(before + 1);
    await advance(SLACK_HELLO_TIMEOUT_MS);
    await accepted(before + 2);
  };

  beforeEach(async () => {
    resetMessenger();
    slack = await startSlackDesktop();
  });
  afterEach(async () => {
    vi.useRealTimers();
    setOnline(true);
    resetMessenger();
    await slack.close();
  });

  it('shows in the open conversation and in its workspace until Slack is back', async () => {
    await openChatApp(slack, GENERAL);
    await waitFor(() => {
      expect(workspaceTitles()).toEqual(['Acme Digital - Pripojené', 'Štúdio Severka - Pripojené']);
    });
    expect(shown()).toBe(0);

    cutOff();
    await waitFor(() => {
      expect(shown()).toBe(1);
    });
    expect(workspaceTitles()).toEqual([
      `Acme Digital - ${CHAT_OUTAGE_TEXT}`,
      'Štúdio Severka - Pripojené',
    ]);

    slack.door.reachable = true;
    await waitFor(() => {
      expect(shown()).toBe(0);
    });
    expect(workspaceTitles()).toEqual(['Acme Digital - Pripojené', 'Štúdio Severka - Pripojené']);
  });

  it('shows above the conversations of the workspace', async () => {
    await openChatApp(slack, WORKSPACE);
    cutOff();
    await waitFor(() => {
      expect(shown()).toBe(1);
    });
  });

  it('says that new messages are late when only the live connection is blocked', async () => {
    await openChatApp(slack, GENERAL);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    await blockLiveConnection();
    await advance(LATE_AFTER_MS / 2);
    expect(shown(CHAT_LATE_TEXT)).toBe(0);

    await advance(LATE_AFTER_MS / 2);
    await waitFor(() => {
      expect(shown(CHAT_LATE_TEXT)).toBe(1);
    });
    expect(shown()).toBe(0);
    slack.acme.socket.sendsHello = true;
    await advance(SLACK_HELLO_TIMEOUT_MS);
    await waitFor(() => {
      expect(shown(CHAT_LATE_TEXT)).toBe(0);
    });
  });

  it('stays quiet when the network is back in a moment', async () => {
    await openChatApp(slack, GENERAL);
    await messageFeed();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    setOnline(false);
    await advance(OFFLINE_HOLD_MS - 100);
    setOnline(true);
    await advance(OFFLINE_HOLD_MS);
    expect(shown()).toBe(0);

    setOnline(false);
    await advance(OFFLINE_HOLD_MS);
    expect(shown()).toBe(1);
  });
});
