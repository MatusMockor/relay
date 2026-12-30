// @vitest-environment jsdom
import { demoChatIds } from '@relay/client/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetComposers } from '../src/features/messenger/state/composer-store';
import { openConversation, selectFolder } from '../src/features/mail/navigation';
import { chatConversationFolder, type Folder } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { press } from './features-support';
import { resetStores } from './support/render-app';
import { renderSources } from './support/source-app';

const UNIFIED: Folder = { kind: 'unified' };

const feed = () => screen.findByRole('feed', { name: 'Správy' });

const focusLastMessage = async (): Promise<HTMLElement> => {
  const rows = within(await feed()).getAllByRole('article');
  const row = rows.at(-1);
  expect(row).toBeDefined();
  act(() => {
    row?.focus();
  });
  expect(document.activeElement).toBe(row);
  return row ?? document.body;
};

const threadPane = () => screen.queryByRole('complementary', { name: /Vlákno/ });

const place = () => {
  const { folder, openConversationId, openThreadId, overlay } = useUiStore.getState();
  return { folder, openConversationId, openThreadId, overlay };
};

describe('keys on a focused Slack message', () => {
  beforeEach(() => {
    resetStores();
    resetComposers();
  });
  afterEach(() => {
    resetComposers();
    resetStores();
  });

  const openOverList = async () => {
    await renderSources();
    act(() => {
      selectFolder(UNIFIED);
      openConversation(demoChatIds.general);
    });
  };

  it.each(['Enter', 'r'])(
    'opens its thread with %s and closes only that with Escape',
    async (key) => {
      await renderSources();
      act(() => {
        selectFolder(chatConversationFolder(demoChatIds.general));
      });
      const row = await focusLastMessage();
      const before = place();
      expect(press(key, {}, row)).toBe(false);
      await waitFor(() => {
        expect(threadPane()).not.toBeNull();
      });
      press('Escape', {}, document.body);
      await waitFor(() => {
        expect(threadPane()).toBeNull();
      });
      expect(place()).toEqual(before);
    },
  );

  it('closes the thread first and the conversation over the list second', async () => {
    await openOverList();
    press('Enter', {}, await focusLastMessage());
    await waitFor(() => {
      expect(threadPane()).not.toBeNull();
    });
    press('Escape', {}, document.body);
    expect(useUiStore.getState().openConversationId).toBe(demoChatIds.general);
    await waitFor(() => {
      expect(threadPane()).toBeNull();
    });
    press('Escape', {}, document.body);
    expect(place()).toMatchObject({ folder: UNIFIED, openConversationId: null });
  });

  it('moves between messages with arrows and not between conversations', async () => {
    await openOverList();
    const row = await focusLastMessage();
    const before = place();
    press('ArrowUp', {}, row);
    expect(document.activeElement).not.toBe(row);
    expect(place()).toEqual(before);
  });

  it('never runs a mail action with H', async () => {
    await openOverList();
    const row = await focusLastMessage();
    const before = place();
    press('h', {}, row);
    expect(place()).toEqual(before);
  });
});
