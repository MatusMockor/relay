// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import {
  buildDemoState,
  createDemoMailClient,
  type DemoDraftWrites,
  demoIds,
  type DemoState,
} from '@relay/client/demo';
import type { Draft, Message } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../src/state/ui-store';
import { gate, openThreadBySubject, press } from './features-support';
import { deliverQueuedSends, openComposer } from './support/composer';
import { renderApp, resetStores } from './support/render-app';

const LUNCH = demoIds.thread('c-lunch');
const STORED = { name: 'Pôvodný Adresát', email: 'povodny@firma.sk' };

const lunchMessages = (state: DemoState): Message[] => state.threads.get(LUNCH)?.messages ?? [];

const withNewerMessage = (state: DemoState): void => {
  const record = state.threads.get(LUNCH);
  const [first] = lunchMessages(state);
  expect(record).toBeDefined();
  expect(first).toBeDefined();
  if (record !== undefined && first !== undefined) {
    record.messages = [
      ...record.messages,
      {
        ...first,
        id: demoIds.message('c-lunch-newer'),
        from: { name: 'Niekto Iný', email: 'iny@firma.sk' },
        replyTo: [],
      },
    ];
  }
};

const lunchDraft = (state: DemoState): Draft => {
  const draft = state.drafts.find(({ id }) => id === demoIds.draft('lunch'));
  expect(draft).toBeDefined();
  return draft as Draft;
};

const seeded = (patch: Partial<Draft> = {}): DemoState => {
  const state = buildDemoState(new Date());
  withNewerMessage(state);
  state.drafts = state.drafts.map((draft) =>
    draft.id === demoIds.draft('lunch') ? { ...draft, to: [STORED], ...patch } : draft,
  );
  return state;
};

const start = async (state: DemoState, draftWrites?: DemoDraftWrites): Promise<MailClient> => {
  const client = createDemoMailClient({ state, aiStepMs: 0, draftWrites });
  renderApp({ demo: () => client });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  return client;
};

const openFromDrafts = async (subject: string) => {
  press('g', {}, document.body);
  press('d', {}, document.body);
  const list = await screen.findByRole('listbox', { name: 'Konverzácie' });
  const row = await waitFor(() => {
    const found = within(list)
      .getAllByRole('option')
      .find((item) => item.textContent.includes(subject));
    expect(found).toBeDefined();
    return found;
  });
  act(() => {
    fireEvent.click(row ?? document.body);
  });
};

const replyField = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Odpoveď' });

const recipient = () => document.querySelector('#cmp .to-n')?.textContent;

const change = (element: HTMLElement, value: string) => {
  act(() => {
    fireEvent.change(element, { target: { value } });
  });
};

const bodies = (state: DemoState) => state.drafts.map(({ body }) => body);

describe('opening a stored reply', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('keeps its recipient and message from the drafts list although a newer mail came', async () => {
    const state = seeded();
    await start(state);
    await openFromDrafts('Obed v piatok?');
    const area = await replyField();
    expect(recipient()).toBe(STORED.name);

    change(area, 'Upravený text');
    press('Escape', {}, area);
    await waitFor(() => {
      expect(lunchDraft(state)).toMatchObject({
        body: 'Upravený text',
        to: [STORED],
        inReplyToMessageId: demoIds.message('c-lunch-m0'),
      });
    });
  });

  it('keeps its recipient when the reply is reopened with R and sent', async () => {
    const state = seeded();
    await start(state);
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    const area = await replyField();
    expect(recipient()).toBe(STORED.name);

    press('Enter', { ctrlKey: true }, area);
    await deliverQueuedSends();
    await waitFor(() => {
      expect(lunchMessages(state).at(-1)?.to).toEqual([STORED]);
    });
  });

  it('opens a reply to several people in the full editor', async () => {
    const cc = [{ name: null, email: 'kopia@firma.sk' }];
    const state = seeded({ cc });
    await start(state);
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);

    const dialog = await screen.findByRole('dialog', { name: 'Nová správa' });
    expect(within(dialog).getByText('kopia@firma.sk')).toBeTruthy();
    press('Escape', {}, within(dialog).getByRole('textbox', { name: 'Text správy' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    });
    expect(lunchDraft(state).cc).toEqual(cc);
  });
});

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
    await start(state, () => {
      started += 1;
      return saving.wait();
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
    await start(state, () => {
      started += 1;
      return saving.wait();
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
    await start(seeded(), () => Promise.reject(new Error('disk je plný')));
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
});
