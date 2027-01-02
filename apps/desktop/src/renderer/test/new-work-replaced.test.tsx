// @vitest-environment jsdom
import type { ApiErrorBody } from '@relay/shared';
import { act, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  actionIn,
  newWorkFixture,
  type NewWorkFixture,
  openDialog,
  pick,
  pickedIn,
  resetNewWork,
  restartRelay,
  SOURCE_KEYS,
  tap,
  tapWhenFound,
  tapWhenReady,
  TARGETS,
  textOf,
  tile,
  waitForTargets,
  write,
} from './support/new-work';

const TEXT = 'Skontroluj preklady na webe.';
const UNCERTAIN = { status: 'uncertain', message: 'Spojenie sa prerušilo.' } as const;
const CHANGED = {
  code: 'conflict',
  message: 'Nastavenie zdroja sa medzitým zmenilo, nič sa neodoslalo.',
} as const;
const REPLACED = { ...TARGETS, sourceKeys: { hermes: 'hermes-2', paperclip: 'paperclip-2' } };

let app: NewWorkFixture;

const sendPaperclip = async (failure: ApiErrorBody | null = null): Promise<HTMLElement> => {
  const dialog = await openDialog('paperclip');
  await waitForTargets(dialog, 'Firma');
  write(dialog, TEXT);
  app.work.failure = failure;
  await tapWhenReady(dialog, 'Zadať úlohu');
  return dialog;
};

const sentKeys = (): string[] => app.work.writes.start.map(({ sourceKey }) => sourceKey);

beforeEach(() => {
  resetNewWork();
  app = newWorkFixture();
  app.show();
});

afterEach(resetNewWork);

describe('new work for a source that was replaced', () => {
  it('keeps the text and waits for a new choice when nothing was sent', async () => {
    const dialog = await sendPaperclip(CHANGED);
    await within(dialog).findByText(`Úloha nevznikla. ${CHANGED.message}`);
    app.work.failure = null;
    app.work.targets = REPLACED;
    await tapWhenReady(dialog, 'Skúsiť znova');
    await within(dialog).findByText(/Paperclip je v Relay odvtedy nastavený inak. Vyber znova/);

    expect(textOf(dialog).value).toBe(TEXT);
    expect(pickedIn(dialog, 'Firma')).toBe('Vyber');
    expect(pickedIn(dialog, 'Agent')).toBe('Najprv vyber firmu');
    expect(actionIn(dialog, 'Zadať úlohu').disabled).toBe(true);
    pick(dialog, 'Firma', 'Druhá firma');
    expect(within(dialog).queryByText(/nastavený inak/)).toBeNull();
    await tapWhenReady(dialog, 'Zadať úlohu');

    await waitFor(() => {
      expect(sentKeys()).toEqual([SOURCE_KEYS.paperclip, 'paperclip-2']);
    });
  });

  it('asks for a new choice also after a restart', async () => {
    const first = await sendPaperclip(CHANGED);
    await within(first).findByText(`Úloha nevznikla. ${CHANGED.message}`);
    app.work.failure = null;
    app.work.targets = REPLACED;
    act(restartRelay);
    const dialog = await openDialog('hermes');
    tap(tile(dialog, 'Paperclip'));
    await tapWhenReady(dialog, 'Skúsiť znova');

    await within(dialog).findByText(/Vyber znova, komu má zadanie ísť/);
    expect(textOf(dialog).value).toBe(TEXT);
    expect(actionIn(dialog, 'Zadať úlohu').disabled).toBe(true);
  });

  it('sends unconfirmed work again only to the source it went to', async () => {
    app.work.started = UNCERTAIN;
    const dialog = await sendPaperclip();
    await within(dialog).findByText(/Spojenie sa prerušilo/);
    act(restartRelay);
    tap(actionIn(dialog, 'Skontrolovať'));
    await tapWhenFound(dialog, 'Poslať znova');

    await waitFor(() => {
      expect(sentKeys()).toEqual([SOURCE_KEYS.paperclip, SOURCE_KEYS.paperclip]);
    });
  });

  it('keeps unconfirmed work of a replaced source until the owner decides', async () => {
    app.work.started = UNCERTAIN;
    const dialog = await sendPaperclip();
    await within(dialog).findByText(/Spojenie sa prerušilo/);
    tap(actionIn(dialog, 'Skontrolovať'));
    app.work.failure = CHANGED;
    await tapWhenFound(dialog, 'Poslať znova');
    await within(dialog).findByText(/O prvom odoslaní stále nevieme, či vyšlo/);
    app.work.failure = null;
    app.work.targets = REPLACED;
    tap(within(dialog).getAllByRole('button', { name: 'Zavrieť' })[0] ?? dialog);
    act(restartRelay);
    const reopened = await openDialog();

    await within(reopened).findByText(/Zadanie išlo ešte do predošlého nastavenia/);
    expect(textOf(reopened).value).toBe(TEXT);
    expect(textOf(reopened).readOnly).toBe(true);
    for (const name of ['Poslať znova', 'Skontrolovať']) {
      expect(within(reopened).queryByRole('button', { name })).toBeNull();
    }
    expect(within(reopened).queryByRole('combobox')).toBeNull();
    tap(actionIn(reopened, 'Upraviť ako nové zadanie'));

    await within(reopened).findByText(/Vyber znova, komu má zadanie ísť/);
    expect(textOf(reopened).value).toBe(TEXT);
    expect(app.work.writes.start).toHaveLength(2);
  });
});
