// @vitest-environment jsdom
import { act, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
  waitForTargets,
  write,
} from './support/new-work';

const TEXT = 'Skontroluj preklady na webe.';
const UNCERTAIN = { status: 'uncertain', message: 'Spojenie sa prerušilo.' } as const;

let app: NewWorkFixture;

beforeEach(() => {
  resetNewWork();
  app = newWorkFixture();
});

afterEach(resetNewWork);

describe('files of new work', () => {
  it('sends the attached files and refuses what does not fit', async () => {
    app.show();
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Firma');
    const big = new File(['x'], 'velky.zip');
    Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 });
    attach(dialog, [textFile('zadanie.txt'), textFile('prazdny.txt', ''), big]);
    await within(dialog).findByRole('button', { name: 'Odstrániť prílohu zadanie.txt' });
    within(dialog).getByText(/Súbor velky.zip je väčší ako 10 MB./);
    within(dialog).getByText(/Súbor prazdny.txt je prázdny./);
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(1);
    write(dialog, TEXT);
    await tapWhenReady(dialog, 'Zadať úlohu');

    await waitFor(() => {
      expect(app.work.writes.start).toHaveLength(1);
    });
    const [file] = app.work.writes.start[0]?.work.files ?? [];
    expect(file).toMatchObject({ name: 'zadanie.txt', mimeType: 'text/plain' });
    expect(new TextDecoder().decode(file?.bytes)).toBe('ahoj');
  });

  it('takes at most five files', async () => {
    app.show();
    const dialog = await openDialog('hermes');
    await waitForTargets(dialog, 'Profil');
    attach(
      dialog,
      Array.from({ length: 6 }, (_item, index) => textFile(`subor-${String(index)}.txt`)),
    );

    await within(dialog).findByText('Naraz sa dá priložiť najviac 5 súborov.');
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(5);
  });

  it.each(['zadanie.txt', ' zadanie.txt '])(
    'continues the same work with the file "%s" attached again after a restart',
    async (name) => {
      app.work.started = UNCERTAIN;
      app.show();
      const dialog = await openDialog('paperclip');
      await waitForTargets(dialog, 'Firma');
      attach(dialog, [textFile(name)]);
      await within(dialog).findByRole('button', { name: 'Odstrániť prílohu zadanie.txt' });
      write(dialog, TEXT);
      await tapWhenReady(dialog, 'Zadať úlohu');
      await within(dialog).findByText(/Neisté zadanie/);
      act(restartRelay);
      tap(actionIn(dialog, 'Skontrolovať'));

      await within(dialog).findByText(/Relay po reštarte nemá prílohy tohto zadania: zadanie.txt/);
      await within(dialog).findByText(/zatiaľ nie je žiadna nová úloha/);
      expect(within(dialog).queryByRole('button', { name: 'Poslať znova' })).toBeNull();
      for (const strange of [textFile('ine.txt'), textFile('zadanie.txt', 'nove')]) {
        attach(dialog, [strange]);
        await within(dialog).findByText(`Súbor ${strange.name} nie je ten, ktorý sa posielal.`);
      }
      expect(within(dialog).queryByRole('button', { name: 'Poslať znova' })).toBeNull();
      attach(dialog, [textFile(name)]);
      await tapWhenFound(dialog, 'Poslať znova');

      await waitFor(() => {
        expect(app.work.writes.start).toHaveLength(2);
      });
      const [first, second] = app.work.writes.start;
      expect(second).toEqual(first);
    },
  );
});
