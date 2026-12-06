import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { toastStore } from '../src/state/toast-store';
import { actionClient } from './support/action-client';
import {
  advance,
  fillNewMail,
  openNewMail,
  openReply,
  queryEditor,
  renderCompose,
  renderReply,
  send,
  SENT_TOAST,
  toastText,
  UNDO_MS,
  UNSENT,
  values,
  write,
} from './support/composer';
import { hold } from './support/list-clients';
import { tap } from './support/mail-list';
import { failingWhile } from './support/send-recorder';
import { findInbox, queryLayer } from './support/thread-screen';
import { latestToast, OPEN, toastTexts, UNDO, undoButtons } from './support/toasts';

const FAILURE_MS = 10_000;

const unsent = () => screen.queryAllByRole('button', UNSENT);

const openNames = () =>
  screen
    .queryAllByRole('button', { name: OPEN })
    .map((button) => button.getAttribute('aria-label'));

const unsentNames = () => unsent().map((button) => button.getAttribute('aria-label'));

const discard = (): void => {
  tap('Zavrieť');
  tap('Zahodiť');
  expect(queryEditor()).toBeNull();
};

const renderFailing = async () => {
  const failure: { message: string | null } = { message: 'Nejde to' };
  const rendered = await renderCompose({ onSend: failingWhile(failure) });
  fillNewMail('Prvý');
  vi.useFakeTimers();
  send();
  return { ...rendered, failure };
};

describe('recovery after sending', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps Späť and the time of a mail when other toasts appear', async () => {
    const { sent } = await renderCompose();
    fillNewMail();
    vi.useFakeTimers();
    send();
    act(() => {
      toastStore.show('Hotovo');
    });
    expect(toastTexts()).toEqual([SENT_TOAST, 'Hotovo']);
    await advance(UNDO_MS - 1);
    expect(undoButtons()).toHaveLength(1);
    expect(sent).toEqual([]);
    await advance(1);
    expect(undoButtons()).toEqual([]);
    expect(sent).toHaveLength(1);
  });

  it('never reopens a mail that is already being sent', async () => {
    const gate = hold();
    const { sent } = await renderCompose({ onSend: () => gate.released });
    fillNewMail();
    vi.useFakeTimers();
    send();
    const undo = latestToast()?.action?.run;
    expect(undo).toBeDefined();
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
    act(() => {
      undo?.();
    });
    expect(queryEditor()).toBeNull();
    expect(toastText()).toBeNull();
    gate.release();
    await advance(0);
    act(() => {
      undo?.();
    });
    expect(queryEditor()).toBeNull();
    expect(unsent()).toEqual([]);
    expect(sent).toHaveLength(1);
  });

  it('keeps both texts when a mail is undone while another editor is open', async () => {
    const { drafts } = await renderCompose();
    fillNewMail('Prvý', 'Starší text');
    const first = values();
    vi.useFakeTimers();
    send();
    openNewMail();
    write('Text', 'Novší text');
    tap(UNDO);
    expect(toastText()).toBe('Mail sa neodoslal a čaká ako Neodoslaný mail');
    expect(values().body).toBe('Novší text');
    await advance(FAILURE_MS);
    expect(drafts()).toEqual([]);
    expect(values().body).toBe('Novší text');
    expect(unsent().map((button) => button.closest('[inert]') !== null)).toEqual([true]);
    discard();
    expect(unsentNames()).toEqual(['Neodoslaný mail, Prvý, Otvoriť']);
    unsent()[0]?.click();
    await advance(0);
    expect(values()).toEqual(first);
    discard();
    expect(unsent()).toEqual([]);
  });

  it('queues exactly what was sent, whatever is written next', async () => {
    const { drafts } = await renderCompose();
    fillNewMail('Prvý', 'Starší text');
    vi.useFakeTimers();
    send();
    fillNewMail('Druhý', 'Novší text');
    await advance(UNDO_MS);
    expect(drafts().map(({ subject, body }) => [subject, body])).toEqual([['Prvý', 'Starší text']]);
    expect(values()).toMatchObject({ subject: 'Druhý', body: 'Novší text' });
  });

  it('keeps both texts when sending fails while another editor is open', async () => {
    const { failure, drafts } = await renderFailing();
    openNewMail();
    write('Text', 'Novší text');
    await advance(UNDO_MS);
    expect(toastText()).toBe('Odoslanie zlyhalo: Nejde to');
    tap(OPEN);
    expect(toastText()).toBe('Najprv zatvor rozpísaný mail. Neodoslaný mail zostáva uložený.');
    expect(values().body).toBe('Novší text');
    discard();
    expect(unsent()).toHaveLength(1);
    unsent()[0]?.click();
    await advance(0);
    expect(values()).toMatchObject({ subject: 'Prvý', chips: ['a@b.sk'] });
    failure.message = null;
    send();
    await advance(UNDO_MS);
    expect(drafts()).toHaveLength(2);
    expect(unsent()).toEqual([]);
  });

  it('keeps the text after the error toast is gone', async () => {
    await renderFailing();
    await advance(UNDO_MS);
    await advance(FAILURE_MS - 1);
    expect(screen.getByRole('button', { name: OPEN })).toBeDefined();
    await advance(1);
    expect(toastText()).toBeNull();
    for (const name of ['Úlohy', 'Pošta']) {
      act(() => {
        screen.getByRole('tab', { name }).click();
      });
      expect(unsent()).toHaveLength(1);
    }
    unsent()[0]?.click();
    await advance(0);
    expect(values()).toMatchObject({ subject: 'Prvý', body: 'Ahoj, prídeš?' });
    expect(useMobileUi.getState().composer?.recipientText).toBe('Jana <jana@b.sk>');
  });

  it('keeps every failed mail with its own card and entry', async () => {
    const { sent } = await renderFailing();
    fillNewMail('Druhý');
    send();
    await advance(UNDO_MS);
    expect(sent).toHaveLength(2);
    expect(unsentNames()).toEqual([
      'Neodoslaný mail, Prvý, Otvoriť',
      'Neodoslaný mail, Druhý, Otvoriť',
    ]);
    expect(openNames()).toEqual([
      'Otvoriť: Neodoslaný mail, Prvý',
      'Otvoriť: Neodoslaný mail, Druhý',
    ]);
    tap('Otvoriť: Neodoslaný mail, Druhý');
    expect(values().subject).toBe('Druhý');
    expect(openNames()).toEqual(['Otvoriť: Neodoslaný mail, Prvý']);
    discard();
    expect(unsentNames()).toEqual(['Neodoslaný mail, Prvý, Otvoriť']);
    unsent()[0]?.click();
    await advance(0);
    expect(values().subject).toBe('Prvý');
    expect(openNames()).toEqual([]);
  });

  it('keeps failed mails as entries when their cards make room', async () => {
    await renderFailing();
    for (const subject of ['Druhý', 'Tretí', 'Štvrtý']) {
      fillNewMail(subject);
      send();
    }
    await advance(UNDO_MS);
    expect(openNames()).toEqual(
      ['Druhý', 'Tretí', 'Štvrtý'].map((subject) => `Otvoriť: Neodoslaný mail, ${subject}`),
    );
    expect(unsentNames()).toEqual(
      ['Prvý', 'Druhý', 'Tretí', 'Štvrtý'].map((subject) => `Neodoslaný mail, ${subject}, Otvoriť`),
    );
  });

  it('reopens the thread of a failed reply from the entry', async () => {
    const { thread } = await findInbox(actionClient(), () => true);
    await renderReply(thread.id, { onSend: () => Promise.reject(new Error('Nejde to')) });
    openReply();
    write('Text', 'Odpoveď, ktorá sa nestratí');
    vi.useFakeTimers();
    send();
    await advance(UNDO_MS + FAILURE_MS);
    expect(queryLayer()).toBeNull();
    unsent()[0]?.click();
    await advance(0);
    expect(queryLayer()).not.toBeNull();
    expect(values()).toMatchObject({ title: 'Odpoveď', body: 'Odpoveď, ktorá sa nestratí' });
  });

  it('keeps an open thread when new mail above it is sent', async () => {
    const { thread } = await findInbox(actionClient(), () => true);
    await renderCompose();
    fillNewMail();
    vi.useFakeTimers();
    send();
    act(() => {
      useMobileUi.getState().openThread(thread.id, 'mail');
    });
    tap(UNDO);
    expect(queryLayer()).not.toBeNull();
    send();
    expect(useMobileUi.getState().opened?.threadId).toBe(thread.id);
  });
});
