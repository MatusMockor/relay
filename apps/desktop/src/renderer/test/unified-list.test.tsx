// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import {
  createDemoChatClient,
  createDemoMailClient,
  demoChatIds,
  demoIds,
} from '@relay/client/demo';
import type { ChatConversationId } from '@relay/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { conversationKey } from '../src/state/open-item';
import { setUi, useUiStore } from '../src/state/ui-store';
import { resetStores } from './support/render-app';
import { choose, rightClick } from './support/folder-menu';
import { press, renderSources } from './support/source-app';

const GENERAL = conversationKey(demoChatIds.general);

const authorOf = (conversationId: ChatConversationId): string | null | undefined =>
  row(conversationKey(conversationId))?.querySelector('.subj')?.textContent;

const unreadRows = (): number => rows().filter((item) => item.classList.contains('unread')).length;

const rows = (): HTMLElement[] =>
  within(screen.getByRole('listbox', { name: 'Konverzácie' })).getAllByRole('option');

const rowKeys = (): string[] => rows().map((row) => row.dataset.row ?? '');

const mailKeys = (): string[] => rowKeys().filter((key) => !key.startsWith('chat:'));

const everyMail = async (mail = createDemoMailClient({ aiStepMs: 0 })) =>
  (await mail.listThreads({ view: 'inbox', allSplits: true, limit: 200 })).items;

const selected = (): string | undefined =>
  rows().find((row) => row.getAttribute('aria-selected') === 'true')?.dataset.row;

const row = (key: string): HTMLElement | undefined =>
  rows().find((item) => item.dataset.row === key);

const openUnified = async (demoChat?: () => ChatClient) => {
  await renderSources({ demoChat });
  await screen.findByRole('button', { name: /^Acme Digital/ });
  press('g', 'v');
};

const selectRow = (key: string): void => {
  const steps = rowKeys().indexOf(key) - rowKeys().indexOf(selected() ?? '');
  press(...Array.from({ length: Math.abs(steps) }, () => (steps > 0 ? 'j' : 'k')));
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

  it('leaves the author out only when a direct conversation already names them', async () => {
    await openUnified();
    await waitFor(() => {
      expect(rowKeys()).toContain(GENERAL);
    });

    expect(row(conversationKey(demoChatIds.zuzana))?.textContent).toContain('Ďakujem!');
    expect(authorOf(demoChatIds.zuzana)).toBeUndefined();
    expect(authorOf(demoChatIds.katka)).toBe('Ty');
    expect(authorOf(demoChatIds.general)).toBe('Lucia Hrubá');
    expect(authorOf(demoChatIds.trio)).toBe('Lucia Hrubá');
  });

  it('lists mail of exclusive splits that the inbox leaves out', async () => {
    const mail = createDemoMailClient({ aiStepMs: 0 });
    const every = await everyMail(mail);
    const inbox = (await mail.listThreads({ view: 'inbox', limit: 200 })).items;
    expect(every.length).toBeGreaterThan(inbox.length);

    await openUnified();
    await waitFor(() => {
      expect(rowKeys()).toContain(GENERAL);
      expect(mailKeys()).toHaveLength(every.length);
    });

    press('g', 'i');
    await waitFor(() => {
      expect(mailKeys()).toHaveLength(inbox.length);
    });
  });

  it('has one unread row less after a conversation is marked as read', async () => {
    const every = await everyMail();
    await openUnified();
    await waitFor(() => {
      expect(rowKeys()).toContain(GENERAL);
      expect(mailKeys()).toHaveLength(every.length);
    });
    const before = unreadRows();
    expect(before).toBeGreaterThan(1);

    selectRow(GENERAL);
    press('e');

    await waitFor(() => {
      expect(unreadRows()).toBe(before - 1);
    });
  });

  it('narrows the unread rows to the picked account', async () => {
    const every = await everyMail();
    await openUnified();
    await waitFor(() => {
      expect(rowKeys()).toContain(GENERAL);
      expect(mailKeys()).toHaveLength(every.length);
    });
    const before = unreadRows();

    act(() => {
      setUi({ scope: demoIds.account('fl') });
    });

    await waitFor(() => {
      expect(unreadRows()).toBeLessThan(before);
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
    const demo = createDemoChatClient();
    await openUnified(() => ({
      ...demo,
      listConversations: () =>
        down ? Promise.reject(new Error('Slack neodpovedá')) : demo.listConversations(),
    }));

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

  it('drops everything from mail once mail is hidden', async () => {
    await openUnified();
    await waitFor(() => {
      expect(rowKeys()).toContain(GENERAL);
      expect(mailKeys().length).toBeGreaterThan(0);
    });
    rightClick(await screen.findByRole('button', { name: /^Pošta/ }));
    await choose('Skryť zdroj');

    await waitFor(() => {
      expect(mailKeys()).toEqual([]);
    });
    expect(rowKeys()).toContain(GENERAL);
    expect(screen.queryByText('Neprečítané podľa účtu')).toBeNull();
  });
});
