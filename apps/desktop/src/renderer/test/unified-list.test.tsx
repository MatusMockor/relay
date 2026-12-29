// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { conversationKey } from '../src/state/open-item';
import { useUiStore } from '../src/state/ui-store';
import { resetStores } from './support/render-app';
import { press, renderSources } from './support/source-app';

const GENERAL = conversationKey(demoChatIds.general);

const rows = (): HTMLElement[] =>
  within(screen.getByRole('listbox', { name: 'Konverzácie' })).getAllByRole('option');

const rowKeys = (): string[] => rows().map((row) => row.dataset.row ?? '');

const selected = (): string | undefined =>
  rows().find((row) => row.getAttribute('aria-selected') === 'true')?.dataset.row;

const row = (key: string): HTMLElement | undefined =>
  rows().find((item) => item.dataset.row === key);

const openUnified = async (demoChat?: () => ChatClient) => {
  await renderSources({ features: { chat: true }, demoChat });
  await screen.findByRole('button', { name: 'Všetky správy' });
  press('g', 'v');
};

const selectRow = (key: string): void => {
  const steps = rowKeys().indexOf(key) - rowKeys().indexOf(selected() ?? '');
  press(...Array.from({ length: Math.abs(steps) }, () => (steps > 0 ? 'j' : 'k')));
};

const withClient = (change: (client: ChatClient) => Partial<ChatClient>) => (): ChatClient => {
  const base = createDemoChatClient();
  const changes = change(base);
  return new Proxy(base, {
    get: (target, key) => {
      const owner = key in changes ? changes : target;
      const value: unknown = Reflect.get(owner, key);
      return typeof value === 'function' ? (value.bind(owner) as unknown) : value;
    },
  });
};

describe('all messages', () => {
  afterEach(resetStores);

  it('mixes mail with one row per conversation and moves through them with the keyboard', async () => {
    await openUnified();
    await waitFor(() => {
      expect(rowKeys()).toContain(GENERAL);
    });

    const keys = rowKeys();
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.some((key) => !key.startsWith('chat:'))).toBe(true);
    const first = selected();
    press('j');
    expect(selected()).toBe(keys[1]);
    press('k');
    expect(selected()).toBe(first);
    selectRow(GENERAL);
    press('Enter');
    expect(await screen.findByRole('heading', { name: '#vseobecne' })).toBeDefined();
    expect(useUiStore.getState()).toMatchObject({
      openThreadId: null,
      openConversationId: demoChatIds.general,
    });
  });

  it('marks a conversation as read with E and keeps it selected', async () => {
    await openUnified();
    await waitFor(() => {
      expect(row(GENERAL)?.className).toContain('unread');
    });

    selectRow(GENERAL);
    press('e');

    await waitFor(() => {
      expect(row(GENERAL)?.className).not.toContain('unread');
    });
    expect(selected()).toBe(GENERAL);
    expect(await screen.findByText('Prečítané: #vseobecne')).toBeDefined();
  });

  it('explains why E does nothing on a read-only workspace', async () => {
    await openUnified(() => createDemoChatClient({ readOnly: true }));
    await waitFor(() => {
      expect(rowKeys()).toContain(GENERAL);
    });

    selectRow(GENERAL);
    press('e');

    expect(await screen.findByText(/len na čítanie/)).toBeDefined();
    expect(row(GENERAL)?.className).toContain('unread');
  });

  it('keeps mail usable while Slack is down and recovers on retry', async () => {
    let down = true;
    await openUnified(
      withClient((client) => ({
        listConversations: () =>
          down ? Promise.reject(new Error('Slack neodpovedá')) : client.listConversations(),
      })),
    );

    expect(await screen.findByText('Slack sa nepodarilo načítať.')).toBeDefined();
    expect(rows().length).toBeGreaterThan(0);
    expect(rowKeys().some((key) => key.startsWith('chat:'))).toBe(false);

    down = false;
    screen.getByRole('button', { name: 'Skúsiť znova' }).click();
    await waitFor(() => {
      expect(rowKeys()).toContain(GENERAL);
    });
    expect(screen.queryByText('Slack sa nepodarilo načítať.')).toBeNull();
  });
});
