// @vitest-environment jsdom
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { type DiscordShortcut, SOURCE_KEYS } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { openConversation, selectFolder } from '../src/features/mail/navigation';
import {
  composerOf,
  patchComposer,
  resetComposers,
} from '../src/features/messenger/state/composer-store';
import { AGENTS, chatConversationFolder, NEXT } from '../src/state/folders';
import { useToastStore } from '../src/state/toast-store';
import { useUiStore } from '../src/state/ui-store';
import { resetStores } from './support/render-app';
import { press, renderSources } from './support/source-app';

const SHORTCUT: DiscordShortcut = {
  id: 'komunita',
  serverId: '123456789012345678',
  channelId: null,
  label: 'Komunita',
};

const sidebar = () => within(screen.getByRole('navigation', { name: 'Priečinky' }));

const folderNames = (): string[] =>
  sidebar()
    .getAllByRole('button')
    .map((button) => button.textContent);

const openSource = async (name: RegExp): Promise<void> => {
  fireEvent.click(await sidebar().findByRole('button', { name }));
};

describe('navigation of chat, discord and agents', () => {
  afterEach(() => {
    resetComposers();
    resetStores();
  });

  it('shows nothing about a hidden source', async () => {
    await renderSources({
      hiddenSources: SOURCE_KEYS.filter((key) => key !== 'mail'),
      discord: { shortcuts: [SHORTCUT], notifications: false },
    });

    const names = folderNames().join('|');
    expect(names).not.toMatch(/Všetky správy|Slack|Acme Digital|Komunita|Agent/);
    press('g', 'v');
    expect(useUiStore.getState().folder).toEqual({ kind: 'inbox', splitId: null });
  });

  it('lists workspaces, conversations, shortcuts and agents', async () => {
    await renderSources({
      discord: { shortcuts: [SHORTCUT], notifications: false },
    });

    expect(await sidebar().findByRole('button', { name: /^Acme Digital/ })).toBeDefined();
    expect(sidebar().getByRole('button', { name: /^Štúdio Severka/ })).toBeDefined();
    expect(sidebar().queryByRole('button', { name: /^vseobecne/ })).toBeNull();
    await openSource(/^Acme Digital/);
    expect(await sidebar().findByRole('button', { name: /^vseobecne/ })).toBeDefined();
    expect(sidebar().queryByRole('button', { name: 'Komunita' })).toBeNull();
    await openSource(/^Discord.*Web/);
    fireEvent.click(await sidebar().findByRole('button', { name: 'Komunita' }));
    expect(
      await screen.findByRole('region', { name: `Discord - ${SHORTCUT.label}` }),
    ).toBeDefined();
    expect(sidebar().getByRole('button', { name: /^T3 Code/ })).toBeDefined();
  });

  it('counts unread direct messages, channel mentions and nothing for muted channels', async () => {
    await renderSources();
    await openSource(/^Acme Digital/);

    expect(await sidebar().findByRole('button', { name: 'Zuzana Poláková 1' })).toBeDefined();
    expect(sidebar().getByRole('button', { name: 'vseobecne 1' })).toBeDefined();
    expect(sidebar().getByRole('button', { name: 'kavicka' }).className).not.toContain('unread');
    await openSource(/^Štúdio Severka/);
    expect(await sidebar().findByRole('button', { name: 'novy-web Neprečítané' })).toBeDefined();
  });

  it('opens a conversation, returns with Escape and keeps it in the history', async () => {
    await renderSources();
    await sidebar().findByRole('button', { name: /^Acme Digital/ });
    press('g', 'v');
    expect(useUiStore.getState().folder).toEqual({ kind: 'unified' });

    act(() => {
      openConversation(demoChatIds.general);
    });
    expect(await screen.findByRole('heading', { name: '#vseobecne' })).toBeDefined();
    press('Escape');
    expect(useUiStore.getState().openConversationId).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^Späť/ }));
    await waitFor(() => {
      expect(useUiStore.getState().openConversationId).toBe(demoChatIds.general);
    });
  });

  it.each([
    [
      'the unified list',
      () => {
        press('g', 'v');
        openConversation(demoChatIds.general);
      },
    ],
    [
      'the sidebar',
      () => {
        selectFolder(chatConversationFolder(demoChatIds.general));
      },
    ],
  ])('marks a conversation opened from %s as read with E', async (_, open) => {
    await renderSources();
    await sidebar().findByRole('button', { name: /^Acme Digital/ });
    act(open);
    await screen.findByRole('feed', { name: 'Správy' });
    press('e');

    await waitFor(() => {
      expect(useToastStore.getState().toast?.message).toBe('Prečítané: #vseobecne');
    });
  });

  it('writes into an open conversation with R and leaves Tab to the focus order', async () => {
    await renderSources();
    await sidebar().findByRole('button', { name: /^Acme Digital/ });
    const folder = chatConversationFolder(demoChatIds.general);
    act(() => {
      selectFolder(folder);
    });
    const field = await screen.findByRole('textbox', { name: 'Napísať do #vseobecne' });
    const leftToBrowser = fireEvent.keyDown(document.body, { key: 'Tab' });

    expect(leftToBrowser).toBe(true);
    expect(useUiStore.getState().folder).toEqual(folder);

    press('r');
    expect(document.activeElement).toBe(field);
    expect(composerOf({ conversationId: demoChatIds.general, threadTs: null }).text).toBe('');
  });

  it('finds the agent overview in the palette by its sidebar name', async () => {
    await renderSources();
    act(() => {
      fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    });
    const query = await screen.findByRole('textbox', { name: 'Hľadať príkaz' });
    fireEvent.change(query, { target: { value: 'Prehľad agentov' } });
    press('Enter');

    await waitFor(() => {
      expect(useUiStore.getState().folder).toEqual(AGENTS);
    });
  });

  it('forgets drafts of a disconnected workspace only', async () => {
    const chat = createDemoChatClient();
    const acme = { conversationId: demoChatIds.general, threadTs: null };
    const severka = { conversationId: demoChatIds.web, threadTs: null };
    patchComposer(acme, { text: 'pre Acme' });
    patchComposer(severka, { text: 'pre Severku' });
    await renderSources({ demoChat: () => chat });
    await sidebar().findByRole('button', { name: /^Acme Digital/ });
    expect(composerOf(acme).text).toBe('pre Acme');

    await act(() => chat.disconnect(demoChatIds.acme));

    await waitFor(() => {
      expect(composerOf(acme).text).toBe('');
    });
    expect(composerOf(severka).text).toBe('pre Severku');
    expect(window.localStorage.getItem('relay.chat.drafts')).not.toContain('pre Acme');
  });

  it('leaves a folder whose shortcut does not exist', async () => {
    await renderSources();
    act(() => {
      useUiStore.setState({ folder: { kind: 'discord', shortcutId: 'zmazana' } });
    });

    await waitFor(() => {
      expect(useUiStore.getState().folder).toEqual(NEXT);
    });
  });
});
