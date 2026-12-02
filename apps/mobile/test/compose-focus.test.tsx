import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionClient } from './support/action-client';
import {
  editor,
  errorOf,
  expectFocus,
  field,
  fillNewMail,
  openNewMail,
  openReply,
  queryEditor,
  renderCompose,
  renderReply,
  send,
  write,
} from './support/composer';
import { freezeTapClock } from './support/frozen-clock';
import { tap } from './support/mail-list';
import { findInbox, layer, queryLayer } from './support/thread-screen';

const button = (name: string) => screen.getByRole('button', { name });

const anyThread = async () =>
  (await findInbox(actionClient(), ({ thread }) => !thread.unread)).thread.id;

describe('focus in the composer', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts new mail in Komu and returns to the compose button', async () => {
    await renderCompose();
    openNewMail();
    await expectFocus(() => field('Komu'));
    tap('Zavrieť');
    await expectFocus(() => button('Napísať mail'));
  });

  it('keeps focus when a tap reaches only the app behind the opening editor', async () => {
    await renderCompose();
    openNewMail();
    await expectFocus(() => field('Komu'));
    const app = editor().parentElement ?? document.body;
    expect(app.className).toBe('m-app');
    expect(fireEvent.mouseDown(app)).toBe(false);
    expect(fireEvent.mouseDown(field('Text'))).toBe(true);
  });

  it('starts a reply in the text and returns to Odpovedať', async () => {
    await renderReply(await anyThread());
    openReply();
    await expectFocus(() => field('Text'));
    write('Text', 'Ahoj');
    tap('Zavrieť');
    tap('Zahodiť');
    await expectFocus(() => button('Odpovedať'));
  });

  it('starts a reply without a recipient in Komu', async () => {
    await renderReply(await anyThread(), {
      wrap: (client) => ({
        ...client,
        getThread: async (id) => {
          const loaded = await client.getThread(id);
          const [own] = await client.listAccounts();
          const from = { name: null, email: own?.email ?? '' };
          return {
            ...loaded,
            thread: { ...loaded.thread, participants: [from] },
            messages: loaded.messages.map((message) => ({ ...message, from })),
          };
        },
      }),
    });
    openReply();
    await expectFocus(() => field('Komu'));
    expect(errorOf('Komu')).toBeNull();
    expect(editor().querySelectorAll('.m-chip')).toHaveLength(0);
  });

  it('returns to the last field after Pokračovať v písaní', async () => {
    await renderCompose();
    openNewMail();
    write('Text', 'Ahoj');
    act(() => {
      field('Predmet').focus();
    });
    act(() => {
      button('Zavrieť').focus();
    });
    tap('Zavrieť');
    expect(document.activeElement).toBe(button('Pokračovať v písaní'));
    tap('Pokračovať v písaní');
    await expectFocus(() => field('Predmet'));
  });

  it('is a layer over the thread without edge back', async () => {
    await renderReply(await anyThread());
    const thread = layer();
    openReply();
    expect(thread.isConnected).toBe(true);
    expect(thread.hasAttribute('inert')).toBe(true);
    expect(document.querySelector('.m-background')?.hasAttribute('inert')).toBe(true);
    expect(editor().closest('[inert]')).toBeNull();
    expect(editor().querySelector('.m-edge')).toBeNull();
    expect(editor().textContent).toContain('Ukážkové dáta');
    expect(editor().nextElementSibling).toBe(document.querySelector('.m-toasts'));
    expect(document.querySelector('.m-toasts')?.closest('[inert]')).toBeNull();
    write('Text', 'Ahoj');
    fireEvent.keyDown(field('Text'), { key: 'Escape' });
    expect(queryEditor()).not.toBeNull();
  });

  it('keeps a second tap away from the list after sending', async () => {
    await renderCompose();
    fillNewMail();
    freezeTapClock();
    send();
    tap(/^Účet: /);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Účet: / }));
    expect(screen.getByRole('dialog', { name: 'Účet' })).toBeDefined();
  });

  it('keeps a second tap away from the thread below', async () => {
    await renderReply(await anyThread());
    openReply();
    freezeTapClock();
    tap('Zavrieť');
    expect(queryEditor()).toBeNull();
    tap('Späť na Doručenú poštu');
    expect(queryLayer()).not.toBeNull();
    fireEvent.click(button('Späť na Doručenú poštu'));
    expect(queryLayer()).toBeNull();
  });
});
