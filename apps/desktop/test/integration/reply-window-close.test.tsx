// @vitest-environment jsdom
import './support/node-abort-globals';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSessionStore } from '../../src/renderer/src/session/session-store';
import { gate, openThreadBySubject, press, settle } from '../../src/renderer/test/features-support';
import { later } from '../../src/renderer/test/support/later';
import { REVIEW, SUGGESTED, TEXT } from '../../src/renderer/test/support/review-mail';
import { change } from './support/closing-desktop';
import {
  bodies,
  createRecoveryDesktop,
  type RecoveryDesktop,
  refuse,
} from './support/recovery-desktop';

const field = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Odpoveď' });

const typeReply = async (): Promise<void> => {
  await openThreadBySubject(REVIEW);
  press('r', {}, document.body);
  change(await field(), TEXT);
};

const openSuggestion = async (): Promise<string> => {
  press('Escape', {}, await field());
  await screen.findByText('Pozriem do obeda');
  press('1', { code: 'Digit1' }, document.body);
  const { value } = await field();
  expect(value).toContain(SUGGESTED);
  return value;
};

describe('replies when the window closes', () => {
  let desktop: RecoveryDesktop;

  beforeEach(async () => {
    desktop = await createRecoveryDesktop();
  });
  afterEach(async () => {
    vi.useRealTimers();
    await desktop.end();
  });

  it('keeps both replies of one thread that are still being saved', async () => {
    const writing = gate();
    const { close } = await desktop.start({ draftWrites: () => writing.wait().then(refuse) });
    await typeReply();
    const suggested = await openSuggestion();
    press('Escape', {}, await field());

    const closing = close();
    writing.open();
    await closing;

    expect(new Set(await desktop.copies())).toEqual(new Set([TEXT, suggested]));
  });

  it('puts aside a reply that fails while another one is open in the thread', async () => {
    const writing = gate();
    const answers = [() => writing.wait().then(refuse)];
    await desktop.start({ draftWrites: () => answers.shift()?.() ?? Promise.resolve() });
    await typeReply();
    const suggested = await openSuggestion();

    writing.open();

    await waitFor(async () => {
      expect(await desktop.copies()).toEqual([TEXT]);
    });
    expect((await field()).value).toBe(suggested);
  });

  it('stays open once with a warning when the chosen account was disconnected', async () => {
    const { window, isOpen, close } = await desktop.start();
    await typeReply();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /^Odosielateľ: / }));
    });
    act(() => {
      fireEvent.click(
        within(screen.getByRole('menu')).getByRole('menuitemradio', { name: /meno@studio\.sk/ }),
      );
    });
    const chosen = desktop.state.accounts.find(({ email }) => email === 'meno@studio.sk');
    expect(chosen).toBeDefined();
    await act(async () => {
      if (chosen !== undefined) {
        await useSessionStore.getState().services?.client.removeAccount(chosen.id);
      }
    });
    await screen.findByRole('button', { name: /^Odosielateľ už nie je pripojený/ });

    window.close();
    expect(await screen.findByText(/^Okno ostalo otvorené/)).toBeDefined();
    await settle();
    expect(isOpen()).toBe(true);
    expect((await field()).value).toBe(TEXT);
    expect(await desktop.copies()).toEqual([]);
    expect(bodies(desktop.state)).not.toContain(TEXT);

    window.close();
    await settle();
    expect(isOpen()).toBe(true);

    later(2_000);
    await close();
  });
});
