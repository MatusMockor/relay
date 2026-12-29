// @vitest-environment jsdom
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi, useUiStore } from '../src/state/ui-store';
import { demoClient } from './features-support';
import { messageRow } from './support/messenger';
import { notifyingPlatform } from './support/notifying-platform';
import { renderApp, resetStores } from './support/render-app';

const FEATURES = { chat: true, discord: false, launcher: false, agentOverview: false };

const startApp = async (chat: boolean) => {
  const demoChat = createDemoChatClient();
  const notifying = notifyingPlatform({ features: { ...FEATURES, chat } });
  renderApp({ platform: notifying.platform, demo: demoClient, demoChat: () => demoChat });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  return { ...notifying, demoChat };
};

const threadPane = () => screen.queryByRole('complementary', { name: 'Vlákno' });

describe('opening a conversation from a desktop notification', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('opens the conversation over settings and an open mail, without a thread', async () => {
    const { open } = await startApp(true);
    const [thread] = (await demoClient().listThreads({ view: 'inbox' })).items;
    act(() => {
      setUi({
        openThreadId: thread?.id ?? null,
        overlay: { kind: 'settings', section: 'notifications', adding: false },
      });
    });
    open({ conversationId: demoChatIds.general, threadTs: null });

    expect(await messageRow('Zákazník schválil')).toBeDefined();
    expect(threadPane()).toBeNull();
    expect(useUiStore.getState()).toMatchObject({
      folder: { kind: 'chatConversation', conversationId: demoChatIds.general },
      openThreadId: null,
      overlay: null,
    });
  });

  it('opens the thread of a reply, also in the conversation that is already open', async () => {
    const { open, demoChat } = await startApp(true);
    const { messages } = await demoChat.listMessages({
      conversationId: demoChatIds.general,
      before: null,
      limit: 50,
    });
    const root = messages.find((message) => message.replyCount > 0);
    expect(root).toBeDefined();
    const target = { conversationId: demoChatIds.general, threadTs: root?.ts ?? null };
    open(target);
    expect(await screen.findByRole('complementary', { name: 'Vlákno' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /^Zavrieť vlákno/ }));
    expect(threadPane()).toBeNull();
    open(target);
    expect(await screen.findByRole('complementary', { name: 'Vlákno' })).toBeDefined();
  });

  it('keeps an open compose window', async () => {
    const { open } = await startApp(true);
    const overlay = { kind: 'compose', init: { subject: 'Rozpísané' }, scope: 'all' } as const;
    act(() => {
      setUi({ overlay });
    });
    open({ conversationId: demoChatIds.general, threadTs: null });

    expect(useUiStore.getState()).toMatchObject({
      overlay,
      folder: { kind: 'chatConversation', conversationId: demoChatIds.general },
    });
  });

  it('returns to the inbox when chat was turned off before the click', async () => {
    const { open } = await startApp(false);
    open({ conversationId: demoChatIds.general, threadTs: null });

    await waitFor(() => {
      expect(useUiStore.getState().folder).toEqual({ kind: 'inbox', splitId: null });
    });
  });
});
