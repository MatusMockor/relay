// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { demoClient, openThreadBySubject, press, settle } from './features-support';
import { deliverQueuedSends, openComposer, UNDO_WINDOW_MS } from './support/composer';
import { renderApp, resetStores } from './support/render-app';

const RETURNED = 'Mail „Zmluva“ sa neodoslal, je v Konceptoch.';

interface OpenWindow {
  readonly client: MailClient;
  readonly end: () => void;
}

const windowOver = (client: MailClient): OpenWindow => {
  const state = { ended: false };
  const unlessEnded = <Result,>(run: () => Promise<Result>): Promise<Result> =>
    state.ended ? Promise.reject(new Error('Okno je zavreté')) : run();
  return {
    client: {
      ...client,
      send: (input) => unlessEnded(() => client.send(input)),
      createDraft: (input) => unlessEnded(() => client.createDraft(input)),
    },
    end: () => {
      state.ended = true;
    },
  };
};

const start = async (client: MailClient): Promise<OpenWindow> => {
  const opened = windowOver(client);
  renderApp({ demo: () => opened.client, undoSendMs: UNDO_WINDOW_MS });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  return opened;
};

const closeWindow = () => {
  act(() => {
    window.dispatchEvent(new Event('beforeunload'));
  });
};

const restart = async (opened: OpenWindow, client: MailClient): Promise<OpenWindow> => {
  closeWindow();
  await settle();
  const kept = Object.keys(window.localStorage).map(
    (key) => [key, window.localStorage.getItem(key) ?? ''] as const,
  );
  opened.end();
  await deliverQueuedSends();
  resetStores();
  kept.forEach(([key, value]) => {
    window.localStorage.setItem(key, value);
  });
  const next = await start(client);
  await settle();
  return next;
};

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
    .filter((text) => text.startsWith('Mail „'));

const open = () => {
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: 'Otvoriť' }));
  });
};

describe('mail that returned to the drafts when the window closed', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('is announced once at the next start and opens from the notice', async () => {
    const client = demoClient();
    const opened = await start(client);
    send('Zmluva', 'Posielam zmluvu');
    const reopened = await restart(opened, client);

    expect(notices()).toEqual([RETURNED]);
    open();
    expect(notices()).toEqual([]);
    const dialog = screen.getByRole('dialog', { name: 'Nová správa' });
    expect(within(dialog).getByRole('textbox', { name: 'Text správy' })).toHaveProperty(
      'value',
      'Posielam zmluvu',
    );
    press('Escape', {}, within(dialog).getByRole('textbox', { name: 'Text správy' }));

    await restart(reopened, client);
    expect(notices()).toEqual([]);
  });

  it('stays until it is closed', async () => {
    const client = demoClient();
    const opened = await start(client);
    send('Zmluva', 'Posielam zmluvu');
    await restart(opened, client);
    press('e', {}, document.body);
    expect(notices()).toEqual([RETURNED]);

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Zavrieť oznámenie' }));
    });
    expect(notices()).toEqual([]);
  });

  it('opens a returned reply in its thread', async () => {
    const client = demoClient();
    const opened = await start(client);
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
    change(area, 'Prídem o dvanástej');
    press('Enter', { ctrlKey: true }, area);
    await restart(opened, client);

    expect(notices()).toEqual(['Mail „Re: Obed v piatok?“ sa neodoslal, je v Konceptoch.']);
    open();
    await screen.findByRole('heading', { level: 1, name: 'Obed v piatok?' });
    expect(await screen.findByRole('textbox', { name: 'Odpoveď' })).toHaveProperty(
      'value',
      'Prídem o dvanástej',
    );
  });

  it('announces every returned mail', async () => {
    const client = demoClient();
    const opened = await start(client);
    send('Zmluva', 'Prvá verzia');
    send('Ponuka', 'Druhý mail');
    await restart(opened, client);

    expect(notices()).toEqual([RETURNED, 'Mail „Ponuka“ sa neodoslal, je v Konceptoch.']);
  });

  it('says nothing about mail that was sent or is only being written', async () => {
    const client = demoClient();
    const opened = await start(client);
    send('Odoslaná', 'Táto odišla');
    await deliverQueuedSends();
    write('Zmluva', 'Rozpísaný mail');
    await restart(opened, client);

    await waitFor(async () => {
      expect((await client.listDrafts()).map(({ body }) => body)).toContain('Rozpísaný mail');
    });
    expect(notices()).toEqual([]);
  });

  it('forgets a mail that was sent although the window announced its closing', async () => {
    const client = demoClient();
    const opened = await start(client);
    send('Zmluva', 'Okno ostalo otvorené');
    closeWindow();
    await deliverQueuedSends();
    await restart(opened, client);

    expect(notices()).toEqual([]);
  });

  it('forgets a mail taken back although the window announced its closing', async () => {
    const client = demoClient();
    const opened = await start(client);
    send('Zmluva', 'Vzatý späť');
    closeWindow();
    act(() => {
      fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: /^Späť/ }));
    });
    await restart(opened, client);

    expect(notices()).toEqual([]);
  });

  it('tells the truth when the draft could not be saved', async () => {
    const base = demoClient();
    const client: MailClient = {
      ...base,
      createDraft: () => Promise.reject(new Error('disk je plný')),
    };
    const opened = await start(client);
    send('Zmluva', 'Stratený mail');
    await restart(opened, client);

    expect(notices()).toEqual(['Mail „Zmluva“ sa neodoslal a v Konceptoch sa nenašiel.']);
    expect(screen.queryByRole('button', { name: 'Otvoriť' })).toBeNull();
  });
});
