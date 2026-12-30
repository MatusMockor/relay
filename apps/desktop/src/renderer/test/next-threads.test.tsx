// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import type { ChatConversationKind } from '@relay/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '../src/state/ui-store';
import {
  nextRegion,
  press,
  renderNext,
  resetNext,
  rowOf,
  sectionNames,
} from './support/render-next';
import { ASKED_TEXT, LAST_TEXT, threadClient } from './support/thread-workspace';

const conversationId = demoChatIds.general;

const nextFolder = () => screen.getByRole('button', { name: /^Na rade/ });

const pass = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe('threads in what is next', () => {
  beforeEach(() => {
    resetNext();
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetNext();
  });

  it.each<[string, ChatConversationKind, boolean, string]>([
    ['a mention in a channel', 'channel', true, 'Zmienka vo vlákne'],
    ['a reply in a direct conversation', 'direct', false, 'Odpoveď vo vlákne'],
    ['a reply in a group', 'group', false, 'Odpoveď vo vlákne'],
  ])('counts %s among the messages', async (_, kind, isMention, label) => {
    const { client, key } = await threadClient(kind, isMention);
    renderNext({ chat: client });

    await waitFor(() => {
      expect(rowOf(key)?.textContent).toContain(label);
    });
    expect(rowOf(key)?.textContent).toContain(isMention ? ASKED_TEXT : LAST_TEXT);
    expect(sectionNames()).toContain('Zmienky a priame správy');
    expect(sectionNames()).not.toContain('Odpovede vo vláknach');
    expect(nextFolder().textContent).toBe('Na rade1');
  });

  it.each<ChatConversationKind>(['channel', 'privateChannel'])(
    'lists a reply without a mention in a %s apart and does not count it',
    async (kind) => {
      const { client, key } = await threadClient(kind, false);
      renderNext({ chat: client });

      await waitFor(() => {
        expect(rowOf(key)?.textContent).toContain(LAST_TEXT);
      });
      const group = nextRegion().getByRole('group', { name: /^Odpovede vo vláknach/ });
      expect(group.contains(rowOf(key) ?? null)).toBe(true);
      expect(sectionNames()).not.toContain('Zmienky a priame správy');
      expect(nextFolder().textContent).toBe('Na rade');
      fireEvent.click(nextRegion().getByRole('tab', { name: 'Na riešenie' }));
      expect(rowOf(key)).toBeUndefined();
    },
  );

  it('does not take the preview for reading', async () => {
    const { client, key } = await threadClient('channel', true);
    renderNext({ chat: client });
    await waitFor(() => {
      expect(rowOf(key)).toBeDefined();
    });
    fireEvent.click(rowOf(key) ?? document.body);
    const panel = within(screen.getByRole('complementary', { name: 'Pravý panel' }));
    expect(await panel.findByText(LAST_TEXT)).toBeDefined();
    await pass(1_300);

    expect(await client.listAttention()).toHaveLength(1);
    expect(rowOf(key)).toBeDefined();
  });

  it('opens the thread at the reply and drops the row once it was seen', async () => {
    const { client, key } = await threadClient('channel', true);
    renderNext({ chat: client });
    await waitFor(() => {
      expect(rowOf(key)).toBeDefined();
    });
    fireEvent.click(rowOf(key) ?? document.body);
    press('Enter');

    const thread = await screen.findByRole('complementary', { name: 'Vlákno' });
    const feed = await within(thread).findByRole('feed', { name: 'Správy vo vlákne' });
    await waitFor(() => {
      expect(feed.contains(document.activeElement)).toBe(true);
      expect(document.activeElement?.closest('article')?.textContent).toContain(ASKED_TEXT);
    });
    expect(useUiStore.getState().folder).toEqual({ kind: 'chatConversation', conversationId });
    await waitFor(
      async () => {
        expect(await client.listAttention()).toEqual([]);
      },
      { timeout: 3_000 },
    );

    fireEvent.click(nextFolder());
    await waitFor(() => {
      expect(nextRegion().queryAllByRole('option').length).toBeGreaterThan(0);
    });
    expect(rowOf(key)).toBeUndefined();
    expect(nextFolder().textContent).toBe('Na rade');
  });
});
