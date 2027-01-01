// @vitest-environment jsdom
import { act, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agentsFolder } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import {
  actionIn,
  attach,
  newWorkFixture,
  type NewWorkFixture,
  openDialog,
  resetNewWork,
  restartRelay,
  tap,
  tapWhenFound,
  tapWhenReady,
  textFile,
  textOf,
  waitForTargets,
  write,
} from './support/new-work';

const TEXT = 'Skontroluj preklady na webe.';
const DAY_MS = 24 * 60 * 60 * 1000;
const UNCERTAIN = { status: 'uncertain', message: 'Spojenie sa prerušilo.' } as const;
const EXPIRED = /Relay už nevie zistiť, či úloha vznikla/;

let app: NewWorkFixture;

const sendUncertain = async (
  source: 'hermes' | 'paperclip',
  field: string,
  action: string,
): Promise<HTMLElement> => {
  const dialog = await openDialog(source);
  await waitForTargets(dialog, field);
  write(dialog, TEXT);
  await tapWhenReady(dialog, action);
  await within(dialog).findByText(/Spojenie sa prerušilo/);
  return dialog;
};

const sendPaperclip = () => sendUncertain('paperclip', 'Firma', 'Zadať úlohu');

const daysLater = (days: number): void => {
  vi.setSystemTime(Date.now() + days * DAY_MS);
};

const expectNoRepeat = (dialog: HTMLElement): void => {
  for (const name of ['Poslať znova', 'Skontrolovať']) {
    expect(within(dialog).queryByRole('button', { name })).toBeNull();
  }
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  resetNewWork();
  app = newWorkFixture();
  app.work.started = UNCERTAIN;
  app.show();
});

afterEach(() => {
  vi.useRealTimers();
  resetNewWork();
});

describe('unconfirmed work older than Paperclip remembers', () => {
  it('is never sent again and can be ordered as a new task with a new key', async () => {
    const dialog = await sendPaperclip();
    daysLater(6.1);
    act(restartRelay);

    await within(dialog).findByText(EXPIRED);
    expectNoRepeat(dialog);
    expect(textOf(dialog).readOnly).toBe(true);
    expect(textOf(dialog).value).toBe(TEXT);
    tap(actionIn(dialog, 'Upraviť ako nové zadanie'));
    await tapWhenReady(dialog, 'Zadať úlohu');

    await waitFor(() => {
      expect(app.work.writes.start).toHaveLength(2);
    });
    const keys = app.work.writes.start.map(({ requestKey }) => requestKey);
    expect(new Set(keys).size).toBe(2);
  });

  it('names the files that a new order needs again after a restart', async () => {
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Firma');
    attach(dialog, [textFile('zadanie.txt')]);
    await within(dialog).findByRole('button', { name: 'Odstrániť prílohu zadanie.txt' });
    write(dialog, TEXT);
    await tapWhenReady(dialog, 'Zadať úlohu');
    await within(dialog).findByText(/Spojenie sa prerušilo/);
    daysLater(6.1);
    act(restartRelay);

    await within(dialog).findByText(/treba znova priložiť súbory: zadanie.txt\./);
    within(dialog).getByText(/nájdeš len priamo v Paperclipe/);
  });

  it('leads to the overview and keeps the text until the owner decides', async () => {
    const dialog = await sendPaperclip();
    daysLater(6.1);
    act(restartRelay);
    await tapWhenFound(dialog, 'Pozrieť v prehľade');
    expect(useUiStore.getState().folder).toEqual(agentsFolder('paperclip'));

    const reopened = await openDialog();
    await within(reopened).findByText(EXPIRED);
    expect(textOf(reopened).value).toBe(TEXT);
    tap(actionIn(reopened, 'Vzniklo, zahodiť text'));
    expect(textOf(reopened).value).toBe('');
    expect(app.work.writes.start).toHaveLength(1);
  });

  it('is not sent even by a button offered before the time ran out', async () => {
    const dialog = await sendPaperclip();
    tap(actionIn(dialog, 'Skontrolovať'));
    await within(dialog).findByRole('button', { name: 'Poslať znova' });
    daysLater(6.1);
    tap(actionIn(dialog, 'Poslať znova'));

    await within(dialog).findByText(EXPIRED);
    expectNoRepeat(dialog);
    expect(app.work.writes.start).toHaveLength(1);
  });

  it('can still be sent again on the fifth day', async () => {
    const dialog = await sendPaperclip();
    daysLater(5);
    act(restartRelay);
    tap(actionIn(dialog, 'Skontrolovať'));
    await tapWhenFound(dialog, 'Poslať znova');

    await waitFor(() => {
      expect(app.work.writes.start).toHaveLength(2);
    });
    expect(app.work.writes.start[1]).toEqual(app.work.writes.start[0]);
  });

  it('does not limit Hermes, which keeps the conversation under its key', async () => {
    const dialog = await sendUncertain('hermes', 'Profil', 'Začať rozhovor');
    daysLater(30);
    act(restartRelay);

    expect(within(dialog).queryByText(EXPIRED)).toBeNull();
    expect(actionIn(dialog, 'Skontrolovať').disabled).toBe(false);
  });
});
