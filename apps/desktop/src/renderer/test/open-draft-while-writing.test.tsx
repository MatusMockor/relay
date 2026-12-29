// @vitest-environment jsdom
import { demoIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../src/state/ui-store';
import { gate, openThreadBySubject, press, settle } from './features-support';
import { openComposer } from './support/composer';
import { resetStores } from './support/render-app';
import {
  bodies,
  change,
  lunchDraft,
  recipient,
  replyField,
  seeded,
  start,
  STORED,
} from './support/stored-reply';

describe('opening a draft while something else is being written', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  const returnLunch = () => {
    const { accountId, id, subject } = lunchDraft(seeded());
    window.localStorage.setItem(
      'relay.mail.returned',
      JSON.stringify([{ id: 'send-1', accountId, draftId: id, subject }]),
    );
  };

  const writeOtherReply = async (text: string) => {
    await openThreadBySubject('Podklady k DPH za október');
    press('r', {}, document.body);
    change(await replyField(), text);
  };

  const openReturned = async () => {
    const button = await screen.findByRole('button', { name: 'Otvoriť' });
    act(() => {
      fireEvent.click(button);
    });
  };

  it('saves the unfinished reply first', async () => {
    returnLunch();
    const state = seeded();
    await start(state);
    await writeOtherReply('Nedopísaná odpoveď');
    await openReturned();

    await screen.findByRole('heading', { level: 1, name: 'Obed v piatok?' });
    expect((await replyField()).value).toBe(lunchDraft(state).body);
    expect(recipient()).toBe(STORED.name);
    expect(bodies(state).filter((body) => body === 'Nedopísaná odpoveď')).toHaveLength(1);
  });

  it('saves also the text typed into the reply while it was being saved', async () => {
    returnLunch();
    const state = seeded();
    const saving = gate();
    let started = 0;
    await start(state, {
      draftWrites: () => {
        started += 1;
        return saving.wait();
      },
    });
    await writeOtherReply('Nedopísaná odpoveď');
    await openReturned();
    await waitFor(() => {
      expect(started).toBe(1);
    });
    change(await replyField(), 'Nedopísaná odpoveď a ešte veta');
    saving.open();

    await screen.findByRole('heading', { level: 1, name: 'Obed v piatok?' });
    expect((await replyField()).value).toBe(lunchDraft(state).body);
    expect(bodies(state).filter((body) => body.startsWith('Nedopísaná odpoveď'))).toEqual([
      'Nedopísaná odpoveď a ešte veta',
    ]);
  });

  it('saves also the text typed into the new message while it was being saved', async () => {
    returnLunch();
    const state = seeded({ cc: [{ name: null, email: 'kopia@firma.sk' }] });
    const saving = gate();
    let started = 0;
    await start(state, {
      draftWrites: () => {
        started += 1;
        return saving.wait();
      },
    });
    const area = within(openComposer()).getByRole('textbox', { name: 'Text správy' });
    change(area, 'Nedopísaný mail');
    await openReturned();
    await waitFor(() => {
      expect(started).toBe(1);
    });
    change(area, 'Nedopísaný mail a ešte veta');
    saving.open();

    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Text správy' })).toHaveProperty(
        'value',
        lunchDraft(state).body,
      );
    });
    expect(bodies(state).filter((body) => body.startsWith('Nedopísaný mail'))).toEqual([
      'Nedopísaný mail a ešte veta',
    ]);
  });

  it('keeps the unfinished reply open when it cannot be saved', async () => {
    returnLunch();
    await start(seeded(), { draftWrites: () => Promise.reject(new Error('disk je plný')) });
    await writeOtherReply('Nedopísaná odpoveď');
    await openReturned();

    await screen.findByText('Rozpísaný text sa nepodarilo uložiť: disk je plný');
    expect((await replyField()).value).toBe('Nedopísaná odpoveď');
    expect(screen.getByRole('button', { name: 'Otvoriť' })).toBeTruthy();
  });

  it('saves an unfinished new message and replaces it with the draft', async () => {
    returnLunch();
    const state = seeded({ cc: [{ name: null, email: 'kopia@firma.sk' }] });
    await start(state);
    const dialog = openComposer();
    change(within(dialog).getByRole('textbox', { name: 'Text správy' }), 'Nedopísaný mail');
    await openReturned();

    await waitFor(() => {
      expect(screen.getByRole('textbox', { name: 'Text správy' })).toHaveProperty(
        'value',
        lunchDraft(state).body,
      );
    });
    expect(bodies(state).filter((body) => body === 'Nedopísaný mail')).toHaveLength(1);
  });

  it('saves an unfinished new message before it goes to the drafts', async () => {
    const state = seeded();
    const { accountId } = lunchDraft(state);
    window.localStorage.setItem(
      'relay.mail.returned',
      JSON.stringify([{ id: 'send-1', accountId, draftId: null, subject: 'Zmluva' }]),
    );
    await start(state);
    const dialog = openComposer();
    change(within(dialog).getByRole('textbox', { name: 'Text správy' }), 'Nedopísaný mail');
    const button = await screen.findByRole('button', { name: 'Otvoriť Koncepty' });
    act(() => {
      fireEvent.click(button);
    });

    await waitFor(() => {
      expect(useUiStore.getState().folder).toEqual({ kind: 'view', view: 'drafts' });
    });
    expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    expect(bodies(state).filter((body) => body === 'Nedopísaný mail')).toHaveLength(1);
  });

  it('leaves the unfinished reply alone when the draft is gone', async () => {
    returnLunch();
    const state = seeded();
    await start(state);
    await writeOtherReply('Nedopísaná odpoveď');
    const button = await screen.findByRole('button', { name: 'Otvoriť' });
    state.drafts = state.drafts.filter(({ id }) => id !== demoIds.draft('lunch'));
    act(() => {
      fireEvent.click(button);
    });

    await screen.findByText('Koncept už neexistuje, bol odoslaný alebo zmazaný');
    expect((await replyField()).value).toBe('Nedopísaná odpoveď');
    expect(bodies(state)).not.toContain('Nedopísaná odpoveď');
  });

  it('does not touch the text when the same draft is already open', async () => {
    returnLunch();
    const state = seeded();
    await start(state);
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    change(await replyField(), 'Novší text');
    expect(screen.queryByRole('button', { name: 'Otvoriť' })).toBeNull();
    press('r', {}, document.body);
    expect((await replyField()).value).toBe('Novší text');
    expect(useUiStore.getState().reply?.draftId).toBe(demoIds.draft('lunch'));
  });

  it('does not replace the reply that was opened and typed into while the draft was loading', async () => {
    returnLunch();
    const state = seeded();
    const loading = gate();
    let slow = false;
    await start(state, { draftReads: () => (slow ? loading.wait() : Promise.resolve()) });
    slow = true;
    await openReturned();
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    change(await replyField(), 'Práve písaný text');
    loading.open();
    await settle();

    expect((await replyField()).value).toBe('Práve písaný text');
    expect(bodies(state)).not.toContain('Práve písaný text');
  });

  it('does not take away another editor that was opened while the draft was loading', async () => {
    returnLunch();
    const state = seeded();
    const loading = gate();
    let slow = false;
    await start(state, { draftReads: () => (slow ? loading.wait() : Promise.resolve()) });
    slow = true;
    await openReturned();
    const area = within(openComposer()).getByRole('textbox', { name: 'Text správy' });
    change(area, 'Nový mail');
    loading.open();
    await settle();

    expect(screen.getByRole('textbox', { name: 'Text správy' })).toHaveProperty(
      'value',
      'Nový mail',
    );
  });
});
