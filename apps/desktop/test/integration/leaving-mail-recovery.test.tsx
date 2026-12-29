// @vitest-environment jsdom
import './support/node-abort-globals';
import type { DemoState } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gate, press, settle } from '../../src/renderer/test/features-support';
import { startQueuedSends } from '../../src/renderer/test/support/composer';
import { setUi } from '../../src/renderer/src/state/ui-store';
import { change, writeMessage } from './support/closing-desktop';
import {
  createRecoveryDesktop,
  notices,
  type RecoveryDesktop,
  refuse,
  SHORT_DEADLINE_MS,
  UNCERTAIN,
  UNSAVED,
} from './support/recovery-desktop';

const AUTOSAVE_WAIT_MS = 3_000;

describe('text of a mail that was leaving its editor when the window closed', () => {
  let desktop: RecoveryDesktop;
  let state: DemoState;
  const start: RecoveryDesktop['start'] = (options) => desktop.start(options);
  const copies = () => desktop.copies();
  const settled = () => desktop.settled();

  beforeEach(async () => {
    desktop = await createRecoveryDesktop();
    ({ state } = desktop);
  });
  afterEach(() => desktop.end());

  const leaveWhileSending = async (outbox: () => Promise<void>) => {
    const first = await start({ outbox, draftWrites: refuse, deadlineMs: SHORT_DEADLINE_MS });
    press('Enter', { ctrlKey: true }, writeMessage('Práve odchádza'));
    startQueuedSends();
    await first.close();
    expect(await copies()).toEqual(['Práve odchádza']);
  };

  it('makes one draft when the autosave under a sent mail fails and the window closes', async () => {
    const autosaving = gate();
    let started = 0;
    const first = await start({
      draftWrites: async () => {
        started += 1;
        if (started === 1) {
          await autosaving.wait();
          await refuse();
        }
      },
    });
    const body = writeMessage('Odosielaný mail');
    await waitFor(
      () => {
        expect(started).toBe(1);
      },
      { timeout: AUTOSAVE_WAIT_MS },
    );
    press('Enter', { ctrlKey: true }, body);
    first.window.close();
    await waitFor(() => {
      expect(document.body.hasAttribute('inert')).toBe(true);
    });
    await settle();
    autosaving.open();
    await first.close();
    expect(state.drafts.filter(({ subject }) => subject === 'Zmluva')).toHaveLength(1);
    expect(await copies()).toEqual([]);
  });

  it('says that the result is not known when a send did not finish', async () => {
    await leaveWhileSending(() => gate().wait());
    await start({ sentLookups: refuse });
    await waitFor(() => {
      expect(notices()).toEqual([UNCERTAIN]);
    });
  });

  it('is not offered when the unfinished send did leave', async () => {
    const sending = gate();
    const threads = state.threads.size;
    await leaveWhileSending(() => sending.wait());
    const [copy] = await desktop.recoveryCopies.list();
    expect(copy).toBeDefined();
    sending.open();
    await waitFor(() => {
      expect(state.threads.size).toBe(threads + 1);
    });
    await desktop.recoveryCopies.put(copy as NonNullable<typeof copy>);

    await start();
    await settled();
    expect(notices()).toEqual([]);
  });

  it('covers a mail sent during an autosave that never ends', async () => {
    let started = 0;
    const first = await start({
      draftWrites: () => {
        started += 1;
        return gate().wait();
      },
      deadlineMs: SHORT_DEADLINE_MS,
    });
    const body = writeMessage('Prvá verzia');
    await waitFor(
      () => {
        expect(started).toBe(1);
      },
      { timeout: AUTOSAVE_WAIT_MS },
    );
    change(body, 'Konečná verzia');
    press('Enter', { ctrlKey: true }, body);
    await first.close();
    expect(await copies()).toEqual(['Konečná verzia']);
  });

  it('covers a mail that is just being scheduled', async () => {
    const first = await start({
      outbox: () => gate().wait(),
      deadlineMs: SHORT_DEADLINE_MS,
    });
    writeMessage('Odíde zajtra');
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Naplánovať odoslanie/ }));
    });
    const picker = screen.getByRole('dialog', { name: 'Naplánovať odoslanie' });
    act(() => {
      fireEvent.click(within(picker).getByRole('button', { name: /Zajtra/ }));
    });
    await first.close();

    await start();
    await waitFor(() => {
      expect(notices()).toEqual([UNCERTAIN]);
    });
  });

  it('covers a mail that is just being saved from its editor', async () => {
    const first = await start({ draftWrites: () => gate().wait(), deadlineMs: SHORT_DEADLINE_MS });
    press('Escape', {}, writeMessage('Ukladá sa'));
    await first.close();

    await start();
    await waitFor(() => {
      expect(notices()).toEqual([UNSAVED]);
    });
  });

  it('leaves the disk when its account is disconnected', async () => {
    const first = await start({ draftWrites: refuse, deadlineMs: SHORT_DEADLINE_MS });
    writeMessage('Rozpísaný mail');
    await first.close();
    const [copy] = await desktop.recoveryCopies.list();
    const owner = state.accounts.find(({ id }) => id === copy?.content.accountId);
    expect(owner).toBeDefined();

    await start();
    act(() => {
      setUi({ overlay: { kind: 'settings', section: 'accounts', adding: false } });
    });
    const card = await screen.findByRole('region', { name: owner?.displayName });
    act(() => {
      fireEvent.click(within(card).getByRole('button', { name: 'Odpojiť' }));
    });
    const confirm = screen.getByRole('alertdialog', { name: /Odpojiť účet/ });
    act(() => {
      fireEvent.click(within(confirm).getByRole('button', { name: /^Odpojiť/ }));
    });
    await settled();
    expect(notices()).toEqual([]);
  });
});
