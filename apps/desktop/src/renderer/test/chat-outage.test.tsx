// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import type { ChatConnection, ChatEvent } from '@relay/shared';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAT_OUTAGE_TEXT, OFFLINE_HOLD_MS } from '../src/features/sources/use-chat-outage';
import { chatConversationFolder, chatWorkspaceFolder, type Folder } from '../src/state/folders';
import { setUi } from '../src/state/ui-store';
import { resetMessenger } from './support/messenger';
import { advance, setOnline } from './support/search-palette';
import { renderSources } from './support/source-app';

const GENERAL = chatConversationFolder(demoChatIds.general);
const ACME = chatWorkspaceFolder(demoChatIds.acme);

const switchableChat = () => {
  const demo = createDemoChatClient();
  const listeners = new Set<(event: ChatEvent) => void>();
  let status: ChatConnection['status'] = 'ok';
  const client: ChatClient = {
    ...demo,
    listConnections: async () =>
      (await demo.listConnections()).map((connection) =>
        connection.id === demoChatIds.acme ? { ...connection, status } : connection,
      ),
    subscribe: (listener) => {
      listeners.add(listener);
      const stop = demo.subscribe(listener);
      return () => {
        listeners.delete(listener);
        stop();
      };
    },
  };
  const become = async (next: ChatConnection['status']) => {
    status = next;
    act(() => {
      listeners.forEach((listener) => {
        listener({ type: 'connection.changed', connectionId: demoChatIds.acme });
      });
    });
    await advance(0);
    await advance(300);
  };
  return { client, become };
};

const openFolder = async (client: ChatClient, folder: Folder): Promise<void> => {
  await renderSources({ features: { chat: true }, demoChat: () => client });
  await screen.findByRole('button', { name: /Acme Digital/ });
  act(() => {
    setUi({ folder });
  });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  await advance(300);
};

const shown = (): number =>
  screen.queryAllByRole('status').filter((status) => status.textContent === CHAT_OUTAGE_TEXT)
    .length;

const workspaceTitles = (): string[] =>
  screen.getAllByRole('button', { name: /^Všetky konverzácie/ }).map((folder) => folder.title);

describe('Slack outage', () => {
  beforeEach(resetMessenger);
  afterEach(() => {
    vi.useRealTimers();
    setOnline(true);
    resetMessenger();
  });

  it('shows in the open conversation and in its workspace until Slack is back', async () => {
    const { client, become } = switchableChat();
    await openFolder(client, GENERAL);
    expect(shown()).toBe(0);

    await become('connecting');
    expect(shown()).toBe(1);
    expect(workspaceTitles()).toEqual([CHAT_OUTAGE_TEXT, 'Slack, Štúdio Severka']);

    await become('ok');
    expect(shown()).toBe(0);
    expect(workspaceTitles()).toEqual(['Slack, Acme Digital', 'Slack, Štúdio Severka']);
  });

  it('shows above the conversations of the workspace', async () => {
    const { client, become } = switchableChat();
    await openFolder(client, ACME);
    await become('connecting');
    expect(shown()).toBe(1);
  });

  it('stays quiet when the network is back in a moment', async () => {
    const { client } = switchableChat();
    await openFolder(client, GENERAL);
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
