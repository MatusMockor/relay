// @vitest-environment jsdom
import './support/node-abort-globals';
import type { DemoState } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NEXT } from '../../src/renderer/src/state/folders';
import { gate, openThreadBySubject, press, settle } from '../../src/renderer/test/features-support';
import { change, writeMessage } from './support/closing-desktop';
import {
  bodies,
  composedText,
  createRecoveryDesktop,
  notices,
  openNotice,
  type RecoveryDesktop,
  refuse,
  SHORT_DEADLINE_MS,
  UNSAVED,
} from './support/recovery-desktop';

describe('text left on this device when the window closed', () => {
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

  it('is offered at the next start after the save failed, and opens', async () => {
    const first = await start({ draftWrites: refuse });
    writeMessage('Rozpísaný mail');
    await first.close();
    expect(await copies()).toEqual(['Rozpísaný mail']);

    await start();
    await waitFor(() => {
      expect(notices()).toEqual([UNSAVED]);
    });
    openNotice();
    expect(await composedText()).toBe('Rozpísaný mail');
    expect(bodies(state).filter((body) => body === 'Rozpísaný mail')).toHaveLength(1);
    expect(notices()).toEqual([]);
    expect(await copies()).toEqual([]);
  });

  it('is offered and opens also when the app starts on Na rade', async () => {
    const first = await start({ draftWrites: refuse });
    writeMessage('Rozpísaný mail');
    await first.close();

    await start({ folder: NEXT });
    expect(document.title).toBe('Relay · Na rade');
    await waitFor(() => {
      expect(notices()).toEqual([UNSAVED]);
    });
    openNotice();
    expect(await composedText()).toBe('Rozpísaný mail');
  });

  it('is offered at the next start when the save did not finish before the deadline', async () => {
    const first = await start({
      draftWrites: () => gate().wait(),
      deadlineMs: SHORT_DEADLINE_MS,
    });
    writeMessage('Rozpísaný mail');
    await first.close();

    await start();
    await waitFor(() => {
      expect(notices()).toEqual([UNSAVED]);
    });
  });

  it('is on the disk before the save starts and gone after it is confirmed', async () => {
    const seen: string[][] = [];
    const first = await start({
      draftWrites: async () => {
        seen.push(await copies());
      },
    });
    writeMessage('Rozpísaný mail');
    await first.close();

    expect(seen).toEqual([['Rozpísaný mail']]);
    expect(await copies()).toEqual([]);
    expect(bodies(state)).toContain('Rozpísaný mail');
  });

  it('is not offered when the save landed after the deadline', async () => {
    const saving = gate();
    const first = await start({
      draftWrites: () => saving.wait(),
      deadlineMs: SHORT_DEADLINE_MS,
    });
    writeMessage('Rozpísaný mail');
    await first.close();
    const [copy] = await desktop.recoveryCopies.list();
    expect(copy).toBeDefined();
    saving.open();
    await waitFor(() => {
      expect(bodies(state)).toContain('Rozpísaný mail');
    });
    await desktop.recoveryCopies.put(copy as NonNullable<typeof copy>);

    await start();
    await settled();
    expect(notices()).toEqual([]);
  });

  it('offers a mail from the undo window once', async () => {
    const first = await start({ draftWrites: refuse });
    press('Enter', { ctrlKey: true }, writeMessage('Čaká na odoslanie'));
    await first.close();

    await start();
    await waitFor(() => {
      expect(notices()).toEqual([UNSAVED]);
    });
    openNotice();
    expect(await composedText()).toBe('Čaká na odoslanie');
    await settle();
    expect(notices()).toEqual([]);
  });

  it('puts a reply back under its thread', async () => {
    const first = await start({ draftWrites: refuse });
    await openThreadBySubject('Podklady k DPH za október');
    press('r', {}, document.body);
    change(await screen.findByRole('textbox', { name: 'Odpoveď' }), 'Rozpísaná odpoveď');
    await first.close();

    await start();
    await waitFor(() => {
      expect(notices()).toHaveLength(1);
    });
    openNotice();
    await screen.findByRole('heading', { level: 1, name: 'Podklady k DPH za október' });
    expect(await screen.findByRole('textbox', { name: 'Odpoveď' })).toHaveProperty(
      'value',
      'Rozpísaná odpoveď',
    );
  });

  it('is kept and not offered while its account is not here', async () => {
    const first = await start({ draftWrites: refuse });
    writeMessage('Rozpísaný mail');
    await first.close();
    const [copy] = await desktop.recoveryCopies.list();
    const { accounts } = state;
    state.accounts = accounts.filter(({ id }) => id !== copy?.content.accountId);
    expect(state.accounts.length).toBeLessThan(accounts.length);

    await start();
    await settle();
    expect(notices()).toEqual([]);
    expect(await copies()).toEqual(['Rozpísaný mail']);
  });

  it('stays offered when it cannot be saved at the next start either', async () => {
    const first = await start({ draftWrites: refuse });
    writeMessage('Rozpísaný mail');
    await first.close();

    await start({ draftWrites: refuse });
    await waitFor(() => {
      expect(notices()).toEqual([UNSAVED]);
    });
    openNotice();
    await screen.findByText('Rozpísaný text sa nepodarilo uložiť: server neodpovedá');
    expect(notices()).toEqual([UNSAVED]);
    expect(await copies()).toEqual(['Rozpísaný mail']);
  });

  it('is offered again after its notice was only closed', async () => {
    const first = await start({ draftWrites: refuse });
    writeMessage('Rozpísaný mail');
    await first.close();

    const second = await start();
    await waitFor(() => {
      expect(notices()).toEqual([UNSAVED]);
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Zavrieť oznámenie' }));
    });
    expect(notices()).toEqual([]);
    await second.close();

    await start();
    await waitFor(() => {
      expect(notices()).toEqual([UNSAVED]);
    });
  });
});
