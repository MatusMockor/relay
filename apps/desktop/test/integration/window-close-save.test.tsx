// @vitest-environment jsdom
import './support/node-abort-globals';
import { buildDemoState } from '@relay/client/demo';
import { sendQueue } from '@relay/client';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gate, openThreadBySubject, press } from '../../src/renderer/test/features-support';
import { resetStores } from '../../src/renderer/test/support/render-app';
import {
  change,
  type ClosingDesktopOptions,
  startDesktop,
  writeMessage,
} from './support/closing-desktop';

const AUTOSAVE_WAIT_MS = 1_400;

const start = (options: Omit<ClosingDesktopOptions, 'state'>) =>
  startDesktop({ state: buildDemoState(new Date()), ...options });

describe('closing the window over IPC', () => {
  beforeEach(resetStores);
  afterEach(() => {
    sendQueue.resume();
    resetStores();
  });

  it('waits for a slow save of a new message', async () => {
    const saving = gate();
    const { state, window, isOpen } = await start({ draftWrites: () => saving.wait() });
    writeMessage('Rozpísaný mail');
    window.close();
    window.close();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(isOpen()).toBe(true);

    saving.open();
    await waitFor(() => {
      expect(isOpen()).toBe(false);
    });
    expect(state.drafts.filter(({ body }) => body === 'Rozpísaný mail')).toHaveLength(1);
  });

  it('waits for a slow save of a reply', async () => {
    const saving = gate();
    const { state, window, isOpen } = await start({ draftWrites: () => saving.wait() });
    await openThreadBySubject('Podklady k DPH za október');
    press('r', {}, document.body);
    change(await screen.findByRole('textbox', { name: 'Odpoveď' }), 'Rozpísaná odpoveď');
    window.close();
    saving.open();
    await waitFor(() => {
      expect(isOpen()).toBe(false);
    });
    expect(state.drafts.map(({ body }) => body)).toContain('Rozpísaná odpoveď');
  });

  it('keeps a mail in its undo window as a draft and does not send it', async () => {
    const sent: string[] = [];
    const { state, window, isOpen } = await start({
      outbox: () => {
        sent.push('mail');
        return Promise.resolve();
      },
    });
    press('Enter', { ctrlKey: true }, writeMessage('Čaká na odoslanie'));
    window.close();
    await waitFor(() => {
      expect(isOpen()).toBe(false);
    });
    expect(state.drafts.map(({ body }) => body)).toContain('Čaká na odoslanie');
    expect(sent).toEqual([]);
  });

  it('closes after the deadline when saving never ends', async () => {
    const { window, isOpen } = await start({
      draftWrites: () => gate().wait(),
      deadlineMs: 100,
    });
    writeMessage('Rozpísaný mail');
    window.close();
    expect(isOpen()).toBe(true);
    await waitFor(() => {
      expect(isOpen()).toBe(false);
    });
  });

  it('keeps a mail sent during a slow autosave when the window closes right away', async () => {
    const autosaving = gate();
    const sent: string[] = [];
    let started = 0;
    const { state, window, isOpen } = await start({
      draftWrites: () => {
        started += 1;
        return autosaving.wait();
      },
      outbox: () => {
        sent.push('mail');
        return Promise.resolve();
      },
    });
    const body = writeMessage('Prvá verzia');
    await waitFor(
      () => {
        expect(started).toBe(1);
      },
      { timeout: AUTOSAVE_WAIT_MS * 2 },
    );
    change(body, 'Konečná verzia');
    press('Enter', { ctrlKey: true }, body);
    window.close();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(isOpen()).toBe(true);

    autosaving.open();
    await waitFor(() => {
      expect(isOpen()).toBe(false);
    });
    expect(state.drafts.filter(({ subject }) => subject === 'Zmluva')).toHaveLength(1);
    expect(state.drafts.map(({ body: text }) => text)).toContain('Konečná verzia');
    expect(sent).toEqual([]);
  });
});
