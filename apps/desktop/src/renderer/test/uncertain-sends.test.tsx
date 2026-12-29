// @vitest-environment jsdom
import { MailClientError } from '@relay/client';
import { buildDemoState, type DemoState } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { press, settle } from './features-support';
import { restart, start } from './support/app-window';
import { deliverQueuedSends, openComposer } from './support/composer';
import { resetStores } from './support/render-app';
import { bodies, change, openFromDrafts } from './support/stored-reply';

const UNCERTAIN =
  'Nie je isté, či sa mail „Zmluva“ odoslal. Pozri Odoslané, jeho text je v Konceptoch.';
const RETURNED = 'Mail „Zmluva“ sa neodoslal, je v Konceptoch.';
const TEXT = 'Posielam zmluvu';

const connectionLost = () =>
  Promise.reject(new MailClientError({ code: 'internal', message: 'Spojenie sa prerušilo' }));

const rejected = () =>
  Promise.reject(
    new MailClientError({ code: 'provider_error', message: 'connect ECONNREFUSED 127.0.0.1' }),
  );

const compose = () => {
  const dialog = openComposer();
  change(within(dialog).getByRole('textbox', { name: 'Komu' }), 'prva@firma.sk, ');
  change(within(dialog).getByRole('textbox', { name: 'Predmet' }), 'Zmluva');
  const body = within(dialog).getByRole('textbox', { name: 'Text správy' });
  change(body, TEXT);
  return body;
};

const send = () => {
  press('Enter', { ctrlKey: true }, compose());
};

const notices = () =>
  screen
    .queryAllByRole('status')
    .map((item) => item.querySelector('span')?.textContent ?? '')
    .filter((text) => text.includes('„Zmluva“'));

const click = (name: string) => {
  act(() => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

const expectQuestion = async () => {
  const dialog = await screen.findByRole('alertdialog', { name: 'Otvoriť mail znova?' });
  expect(screen.queryByRole('textbox', { name: 'Text správy' })).toBeNull();
  act(() => {
    fireEvent.click(within(dialog).getByRole('button', { name: /^Otvoriť ako koncept/ }));
  });
  expect(await screen.findByRole('textbox', { name: 'Text správy' })).toHaveProperty('value', TEXT);
};

describe('a send with an unknown result', () => {
  let state: DemoState;

  beforeEach(() => {
    resetStores();
    state = buildDemoState(new Date());
  });
  afterEach(resetStores);

  it('keeps the warning and asks before its draft opens', async () => {
    await start(state, { outbox: connectionLost });
    send();
    await deliverQueuedSends();
    await waitFor(() => {
      expect(notices()).toEqual([UNCERTAIN]);
    });
    click('Otvoriť');
    await expectQuestion();
    expect(notices()).toEqual([]);
  });

  it('keeps the warning after a restart, also after its notice was closed', async () => {
    const first = await start(state, { outbox: connectionLost });
    send();
    await deliverQueuedSends();
    await settle();
    const second = await restart(first, state);
    expect(notices()).toEqual([UNCERTAIN]);
    click('Zavrieť oznámenie');
    expect(notices()).toEqual([]);

    await restart(second, state);
    expect(notices()).toEqual([UNCERTAIN]);
    click('Otvoriť');
    await expectQuestion();
  });

  it('asks also when the draft is opened from the drafts', async () => {
    await start(state, { outbox: connectionLost });
    send();
    await deliverQueuedSends();
    await settle();
    await openFromDrafts('Zmluva');
    await expectQuestion();
  });

  it('stays unknown when its text was saved only when the window closed', async () => {
    let works = false;
    const first = await start(state, {
      outbox: connectionLost,
      draftWrites: () => (works ? Promise.resolve() : Promise.reject(new Error('disk je plný'))),
    });
    send();
    await deliverQueuedSends();
    works = true;
    await restart(first, state);
    expect(bodies(state)).toContain(TEXT);
    expect(notices()).toEqual([UNCERTAIN]);
  });

  it('keeps the warning of a mail whose scheduling has an unknown result', async () => {
    await start(state, { outbox: connectionLost });
    compose();
    click('Naplánovať odoslanie');
    const picker = await screen.findByRole('dialog', { name: 'Naplánovať odoslanie' });
    const [preset] = within(picker).getAllByRole('button');
    act(() => {
      fireEvent.click(preset ?? picker);
    });
    await waitFor(() => {
      expect(notices()).toEqual([UNCERTAIN]);
    });
    expect(bodies(state)).toContain(TEXT);
  });

  it('is not claimed when the server refused the mail', async () => {
    let works = false;
    const first = await start(state, {
      outbox: rejected,
      draftWrites: () => (works ? Promise.resolve() : Promise.reject(new Error('disk je plný'))),
    });
    send();
    await deliverQueuedSends();
    works = true;
    await restart(first, state);
    expect(notices()).toEqual([RETURNED]);
    click('Otvoriť');
    expect(await screen.findByRole('textbox', { name: 'Text správy' })).toHaveProperty(
      'value',
      TEXT,
    );
  });
});
