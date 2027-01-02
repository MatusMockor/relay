// @vitest-environment jsdom
import { act, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GONE } from '../src/features/new-work/agent/work-copy';
import { useUiStore } from '../src/state/ui-store';
import { gate } from './support/gate';
import { hideSources } from './support/live-settings';
import {
  actionIn,
  attach,
  COMPANY,
  newWorkFixture,
  type NewWorkFixture,
  openDialog,
  pick,
  pickedIn,
  press,
  resetNewWork,
  restartRelay,
  tap,
  tapWhenReady,
  TARGETS,
  TESTER,
  textFile,
  textOf,
  tile,
  waitForTargets,
  write,
  WRITER,
} from './support/new-work';

const TEXT = 'Porovnaj dve ponuky.';
const VANISHED = '99999999-9999-4999-8999-999999999999';
const HIDDEN = 'Paperclip je skrytý. Vyber, komu má zadanie ísť.';

let app: NewWorkFixture;

beforeEach(() => {
  resetNewWork();
  app = newWorkFixture();
  app.show();
});

afterEach(resetNewWork);

const close = (dialog: HTMLElement): void => {
  press(dialog, { key: 'Escape' });
  expect(useUiStore.getState().overlay).toBeNull();
};

const sendWithShortcut = (dialog: HTMLElement): void => {
  press(textOf(dialog), { key: 'Enter', ctrlKey: true });
};

const chosenTiles = (dialog: HTMLElement): string[] =>
  within(dialog)
    .getAllByRole('radio')
    .filter((item) => item.getAttribute('aria-checked') === 'true')
    .map((item) => item.textContent);

const leavePaperclipDraft = async (): Promise<void> => {
  const dialog = await openDialog('paperclip');
  await waitForTargets(dialog, 'Firma');
  write(dialog, TEXT);
  attach(dialog, [textFile('ponuka.txt')]);
  await within(dialog).findByText('ponuka.txt');
  close(dialog);
};

describe('a draft whose source was hidden', () => {
  it('waits for the choice of another source with its text and files', async () => {
    await leavePaperclipDraft();
    await hideSources('paperclip');
    const dialog = await openDialog();
    await within(dialog).findByText(HIDDEN);

    expect(chosenTiles(dialog)).toEqual([]);
    expect(textOf(dialog).value).toBe(TEXT);
    within(dialog).getByText('ponuka.txt');
    sendWithShortcut(dialog);
    expect(app.work.writes.start).toEqual([]);
    write(dialog, '');
    write(dialog, TEXT);
    expect(chosenTiles(dialog)).toEqual([]);
    tap(tile(dialog, 'Hermes'));
    await waitForTargets(dialog, 'Profil');
    expect(within(dialog).queryByText(HIDDEN)).toBeNull();
    sendWithShortcut(dialog);

    await waitFor(() => {
      expect(app.work.writes.start).toHaveLength(1);
    });
    expect(app.work.writes.start[0]?.work).toMatchObject({ source: 'hermes', text: TEXT });
  });

  it('waits also when the source disappears under the open window and returns to it', async () => {
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Firma');
    write(dialog, TEXT);
    await hideSources('paperclip');
    await within(dialog).findByText(HIDDEN);
    expect(chosenTiles(dialog)).toEqual([]);
    await hideSources();

    await waitForTargets(dialog, 'Firma');
    expect(tile(dialog, 'Paperclip').getAttribute('aria-checked')).toBe('true');
    expect(textOf(dialog).value).toBe(TEXT);
  });

  it.each([
    ['hidden', ['paperclip'], []],
    ['visible', [], ['PaperclipÚloha pre agenta']],
  ] as const)(
    'keeps its %s source when it opens from the list of another one',
    async (_, hidden, chosen) => {
      await leavePaperclipDraft();
      await hideSources(...hidden);
      const dialog = await openDialog('hermes');
      await within(dialog).findByText('ponuka.txt');

      expect(chosenTiles(dialog)).toEqual(chosen);
    },
  );

  it('starts an empty draft with a visible source', async () => {
    const empty = await openDialog('paperclip');
    await waitForTargets(empty, 'Firma');
    close(empty);
    await hideSources('paperclip');
    const dialog = await openDialog();

    expect(tile(dialog, 'Hermes').getAttribute('aria-checked')).toBe('true');
    expect(within(dialog).queryByText(HIDDEN)).toBeNull();
  });
});

describe('a draft for a recipient that the service did not find', () => {
  const leaveDraftForVanished = async (): Promise<void> => {
    const known = await openDialog('paperclip', { companyId: COMPANY, agentId: TESTER });
    await waitForTargets(known, 'Firma');
    close(known);
    const dialog = await openDialog('paperclip', { companyId: COMPANY, agentId: VANISHED });
    await within(dialog).findByText(GONE.paperclip);
    write(dialog, TEXT);
    close(dialog);
  };

  it.each([
    ['', () => undefined],
    [
      ' after a restart',
      () => {
        act(restartRelay);
      },
    ],
  ])('still asks for a choice when it opens again%s', async (_, before) => {
    await leaveDraftForVanished();
    before();
    const dialog = await openDialog();
    await within(dialog).findByText(GONE.paperclip);

    expect(textOf(dialog).value).toBe(TEXT);
    expect(pickedIn(dialog, 'Agent')).toBe('Vyber agenta');
    sendWithShortcut(dialog);
    expect(app.work.writes.start).toEqual([]);
    pick(dialog, 'Agent', 'Redaktor');
    await tapWhenReady(dialog, 'Zadať úlohu');
    await waitFor(() => {
      expect(app.work.writes.start[0]?.work).toMatchObject({ agentId: WRITER });
    });
  });

  it('does not lose it by looking at another source', async () => {
    await leaveDraftForVanished();
    const dialog = await openDialog();
    tap(tile(dialog, 'Hermes'));
    await waitForTargets(dialog, 'Profil');
    tap(tile(dialog, 'Paperclip'));

    await within(dialog).findByText(GONE.paperclip);
    expect(actionIn(dialog, 'Zadať úlohu').disabled).toBe(true);
  });

  it('asks again when the source was replaced by another one meanwhile', async () => {
    const first = await openDialog('hermes', { profile: 'vyskum' });
    await waitForTargets(first, 'Profil');
    write(first, TEXT);
    close(first);
    app.work.targets = { ...TARGETS, sourceKeys: { hermes: 'hermes-2', paperclip: 'paperclip-2' } };
    act(restartRelay);
    const dialog = await openDialog();

    await within(dialog).findByText(/Hermes je v Relay odvtedy nastavený inak. Vyber znova/);
    expect(actionIn(dialog, 'Začať rozhovor').disabled).toBe(true);
  });

  it('forgets it once the text is empty', async () => {
    await leaveDraftForVanished();
    const emptied = await openDialog();
    write(emptied, '');
    close(emptied);
    const dialog = await openDialog();
    await waitForTargets(dialog, 'Firma');

    expect(within(dialog).queryByText(GONE.paperclip)).toBeNull();
    expect(pickedIn(dialog, 'Agent')).toBe('Tester');
  });
});

describe('a draft that is just being sent', () => {
  const REFUSED = { code: 'validation_failed', message: 'Zadanie odmietnuté.' } as const;

  it.each([
    [
      'Paperclip',
      { source: 'paperclip', companyId: COMPANY, agentId: WRITER },
      { source: 'paperclip', companyId: COMPANY, agentId: TESTER },
    ],
    [
      'Hermes',
      { source: 'hermes', profile: 'vyskum' },
      { source: 'paperclip', companyId: COMPANY, agentId: TESTER },
    ],
  ] as const)(
    'stays with its recipient in %s when it is refused after another one was asked for',
    async (_, first, second) => {
      const held = gate();
      app.work.refusedStart = held.wait().then(() => REFUSED);
      const sent = await openDialog(first.source, first);
      await waitForTargets(sent, first.source === 'hermes' ? 'Profil' : 'Firma');
      write(sent, TEXT);
      attach(sent, [textFile('ponuka.txt')]);
      await within(sent).findByText('ponuka.txt');
      sendWithShortcut(sent);
      await within(sent).findByText('Zadávam…');
      close(sent);
      const dialog = await openDialog(second.source, second);
      await within(dialog).findByText('Zadávam…');
      await act(async () => {
        held.open();
        await held.wait();
      });
      await within(dialog).findByText(/Zadanie odmietnuté/);
      app.work.refusedStart = null;
      within(dialog).getByText('ponuka.txt');
      sendWithShortcut(dialog);

      await waitFor(() => {
        expect(app.work.writes.start).toHaveLength(2);
      });
      const [refused, repeated] = app.work.writes.start;
      expect(repeated?.work).toEqual(refused?.work);
      expect(repeated?.work).toMatchObject(first);
    },
  );
});
