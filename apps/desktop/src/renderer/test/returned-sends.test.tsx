// @vitest-environment jsdom
import { buildDemoState, type DemoState } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Draft } from '@relay/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openThreadBySubject, press, settle } from './features-support';
import { closeWindow, restart, start } from './support/app-window';
import { deliverQueuedSends, openComposer } from './support/composer';
import { useUiStore } from '../src/state/ui-store';
import { resetStores } from './support/render-app';

const RETURNED = 'Mail „Zmluva“ sa neodoslal, je v Konceptoch.';
const UNKNOWN = 'Mail „Zmluva“ sa neodoslal. Jeho koncept sa nedá s istotou určiť, pozri Koncepty.';

const change = (element: HTMLElement, value: string) => {
  act(() => {
    fireEvent.change(element, { target: { value } });
  });
};

const write = (subject: string, text: string): HTMLElement => {
  const dialog = openComposer();
  change(within(dialog).getByRole('textbox', { name: 'Komu' }), 'prva@firma.sk, ');
  change(within(dialog).getByRole('textbox', { name: 'Predmet' }), subject);
  const body = within(dialog).getByRole('textbox', { name: 'Text správy' });
  change(body, text);
  return body;
};

const send = (subject: string, text: string) => {
  press('Enter', { ctrlKey: true }, write(subject, text));
};

const notices = () =>
  screen
    .queryAllByRole('status')
    .map((item) => item.querySelector('span')?.textContent ?? '')
    .filter((text) => /^Mail „|^Ďalšie neodoslané/.test(text));

const openNotice = (action: string) => {
  const [button] = screen.getAllByRole('button', { name: action });
  act(() => {
    fireEvent.click(button ?? document.body);
  });
};

const composedText = async (): Promise<string> => {
  const dialog = await screen.findByRole('dialog', { name: 'Nová správa' });
  return within(dialog).getByRole<HTMLTextAreaElement>('textbox', { name: 'Text správy' }).value;
};

const draftOf = (state: DemoState, subject: string): Draft => {
  const draft = state.drafts.find((item) => item.subject === subject);
  expect(draft).toBeDefined();
  return draft as Draft;
};

describe('mail that returned to the drafts when the window closed', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('is announced once at the next start and opens from the notice', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state);
    send('Zmluva', 'Posielam zmluvu');
    const reopened = await restart(opened, state);

    expect(notices()).toEqual([RETURNED]);
    openNotice('Otvoriť');
    expect(await composedText()).toBe('Posielam zmluvu');
    expect(notices()).toEqual([]);
    press('Escape', {}, screen.getByRole('textbox', { name: 'Text správy' }));

    await restart(reopened, state);
    expect(notices()).toEqual([]);
  });

  it('stays until it is closed', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state);
    send('Zmluva', 'Posielam zmluvu');
    await restart(opened, state);
    press('e', {}, document.body);
    expect(notices()).toEqual([RETURNED]);

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Zavrieť oznámenie' }));
    });
    expect(notices()).toEqual([]);
  });

  it('opens a returned reply in its thread', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state);
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    change(area, 'Prídem o dvanástej');
    press('Enter', { ctrlKey: true }, area);
    await restart(opened, state);

    expect(notices()).toEqual(['Mail „Re: Obed v piatok?“ sa neodoslal, je v Konceptoch.']);
    openNotice('Otvoriť');
    await screen.findByRole('heading', { level: 1, name: 'Obed v piatok?' });
    expect(await screen.findByRole('textbox', { name: 'Odpoveď' })).toHaveProperty(
      'value',
      'Prídem o dvanástej',
    );
  });

  it('announces every returned mail', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state);
    send('Zmluva', 'Prvá verzia');
    send('Ponuka', 'Druhý mail');
    await restart(opened, state);

    expect(notices()).toEqual([RETURNED, 'Mail „Ponuka“ sa neodoslal, je v Konceptoch.']);
  });

  it('says nothing about mail that was sent or is only being written', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state);
    send('Odoslaná', 'Táto odišla');
    await deliverQueuedSends();
    write('Zmluva', 'Rozpísaný mail');
    await restart(opened, state);

    await waitFor(() => {
      expect(state.drafts.map(({ body }) => body)).toContain('Rozpísaný mail');
    });
    expect(notices()).toEqual([]);
  });

  it('forgets a mail that was sent although the window announced its closing', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state);
    send('Zmluva', 'Okno ostalo otvorené');
    closeWindow();
    await deliverQueuedSends();
    await restart(opened, state);

    expect(notices()).toEqual([]);
  });

  it('forgets a mail taken back although the window announced its closing', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state);
    send('Zmluva', 'Vzatý späť');
    closeWindow();
    act(() => {
      fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: /^Späť/ }));
    });
    await restart(opened, state);

    expect(notices()).toEqual([]);
  });

  it('says that the draft is not known when it could not be saved', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state, { fullDisk: true });
    send('Zmluva', 'Stratený mail');
    await restart(opened, state);

    expect(notices()).toEqual([UNKNOWN]);
    expect(screen.queryByRole('button', { name: 'Otvoriť' })).toBeNull();
  });

  it('offers the drafts instead of guessing among drafts with the same subject', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state, { fullDisk: true });
    send('Stav Partner API', 'Iný mail s rovnakým predmetom');
    await restart(opened, state);

    expect(notices()).toEqual([UNKNOWN.replace('Zmluva', 'Stav Partner API')]);
    openNotice('Otvoriť Koncepty');
    await waitFor(() => {
      expect(useUiStore.getState().folder).toEqual({ kind: 'view', view: 'drafts' });
    });
    expect(notices()).toEqual([]);
    expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
  });

  it('opens exactly the draft of the mail among drafts with the same subject', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state);
    send('Zmluva', 'Prvá verzia');
    send('Zmluva', 'Druhá verzia');
    await restart(opened, state);

    expect(notices()).toEqual([RETURNED, RETURNED]);
    openNotice('Otvoriť');
    expect(await composedText()).toBe('Prvá verzia');
  });

  it('keeps every mail and shows only a few notices at once', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state);
    const subjects = Array.from({ length: 7 }, (_, index) => `Mail ${String(index + 1)}`);
    subjects.forEach((subject) => {
      send(subject, 'Text');
    });
    const reopened = await restart(opened, state);
    const shown = [
      'Ďalšie neodoslané maily: 5. Pozri Koncepty.',
      'Mail „Mail 6“ sa neodoslal, je v Konceptoch.',
      'Mail „Mail 7“ sa neodoslal, je v Konceptoch.',
    ];
    expect(notices()).toEqual(shown);

    const again = await restart(reopened, state);
    expect(notices()).toEqual(shown);

    openNotice('Otvoriť Koncepty');
    await settle();
    expect(notices()).toEqual(shown.slice(1));
    await restart(again, state);
    expect(notices()).toEqual(shown.slice(1));
  });

  it('disappears when the draft was sent or deleted elsewhere', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state);
    send('Zmluva', 'Prvý mail');
    send('Ponuka', 'Druhý mail');
    const reopened = await restart(opened, state, () => {
      state.drafts = state.drafts.filter(({ subject }) => subject !== 'Zmluva');
    });
    expect(notices()).toEqual(['Mail „Ponuka“ sa neodoslal, je v Konceptoch.']);

    const { id } = draftOf(state, 'Ponuka');
    await reopened.client.send({ source: 'draft', draftId: id });
    openNotice('Otvoriť');
    await waitFor(() => {
      expect(notices()).toEqual([]);
    });
    expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    expect(screen.getByText('Koncept už neexistuje, bol odoslaný alebo zmazaný')).toBeTruthy();
  });

  it('opens the current text of a draft changed elsewhere', async () => {
    const state = buildDemoState(new Date());
    const opened = await start(state);
    send('Zmluva', 'Stará verzia');
    const reopened = await restart(opened, state);
    await reopened.client.updateDraft(draftOf(state, 'Zmluva').id, { body: 'Nová verzia' });

    openNotice('Otvoriť');
    expect(await composedText()).toBe('Nová verzia');
  });
});
