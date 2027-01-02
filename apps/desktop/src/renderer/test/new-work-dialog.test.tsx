// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../src/state/ui-store';
import { agentRunFolder, SOURCES } from '../src/state/folders';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import {
  actionIn,
  ANALYST,
  COMPANY,
  newWorkFixture,
  type NewWorkFixture,
  openDialog,
  OTHER_COMPANY,
  pick,
  pickedIn,
  press,
  resetNewWork,
  tap,
  tapWhenReady,
  textOf,
  tile,
  waitForTargets,
  write,
  WRITER,
} from './support/new-work';
import { settled } from './support/open-work';

const TEXT = 'Priprav prehľad troch dodávateľov.';

let app: NewWorkFixture;

beforeEach(() => {
  resetNewWork();
  app = newWorkFixture();
});

afterEach(resetNewWork);

describe('choosing who gets the new work', () => {
  it('moves between the tiles with arrows as one radio group', async () => {
    app.show();
    const dialog = await openDialog('hermes');
    const group = await within(dialog).findByRole('radiogroup', { name: 'Komu zadať prácu' });
    const tiles = within(group).getAllByRole('radio');

    expect(tiles.map((item) => item.textContent)).toEqual([
      'HermesRozhovor',
      'PaperclipÚloha pre agenta',
      'T3 CodeProgramovanie',
    ]);
    expect(tiles.map((item) => item.tabIndex)).toEqual([0, -1, -1]);
    press(tile(dialog, 'Hermes'), { key: 'ArrowRight' });
    expect(tile(dialog, 'Paperclip').getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(tile(dialog, 'Paperclip'));
    press(tile(dialog, 'Paperclip'), { key: 'ArrowLeft' });
    press(tile(dialog, 'Hermes'), { key: 'ArrowLeft' });
    expect(tile(dialog, 'T3 Code').getAttribute('aria-checked')).toBe('true');
  });

  it('starts on the source the owner came from, otherwise on the last one', async () => {
    app.show();
    const first = await openDialog('paperclip');
    await waitForTargets(first, 'Firma');
    tap(tile(first, 'Hermes'));
    tap(actionIn(first, 'Zavrieť'));

    const second = await openDialog();
    expect(tile(second, 'Hermes').getAttribute('aria-checked')).toBe('true');
    tap(actionIn(second, 'Zavrieť'));
    expect(tile(await openDialog('paperclip'), 'Paperclip').getAttribute('aria-checked')).toBe(
      'true',
    );
  });

  it('does not take the helper class that forbids line breaks', async () => {
    app.show();
    expect((await openDialog()).classList.contains('nw')).toBe(false);
  });

  it('leaves a hidden source out', async () => {
    app.show(['paperclip']);
    const dialog = await openDialog('paperclip');
    await within(dialog).findByRole('radiogroup');

    expect(within(dialog).queryByRole('radio', { name: 'Paperclip' })).toBeNull();
    expect(tile(dialog, 'Hermes').getAttribute('aria-checked')).toBe('true');
  });

  it('leads to the sources when all of them are hidden', async () => {
    app.show(['hermes', 'paperclip', 't3']);
    const dialog = await openDialog();
    tap(await within(dialog).findByRole('button', { name: 'Spravovať zdroje' }));

    expect(useUiStore.getState()).toMatchObject({ overlay: null, folder: SOURCES });
  });

  it('offers to connect a source that is not set up and keeps the text', async () => {
    app.agents.setup = {
      ...app.agents.setup,
      config: { ...app.agents.setup.config, paperclip: null },
    };
    app.show();
    const dialog = await openDialog('paperclip');
    await within(dialog).findByText(/Paperclip ešte nie je pripojený/);

    expect(tile(dialog, 'Paperclip').textContent).toBe('PaperclipPripojiť');
    write(dialog, TEXT);
    press(textOf(dialog), { key: 'Enter', metaKey: true });
    tap(actionIn(dialog, 'Pripojiť Paperclip'));
    expect(useUiStore.getState().overlay).toEqual({
      kind: 'settings',
      section: 'paperclip',
      adding: true,
    });
    expect(app.work.writes.start).toEqual([]);
    expect(textOf(await openDialog('paperclip')).value).toBe(TEXT);
  });

  it('says that the sign-in expired and that a source is offline', async () => {
    app.work.targets = {
      hermes: null,
      paperclip: null,
      problems: {
        hermes: { code: 'signInRequired', message: 'Prihlásenie do Hermesu vypršalo.' },
        paperclip: { code: 'offline', message: 'Paperclip teraz neodpovedá.' },
      },
    };
    app.show();
    const dialog = await openDialog('hermes');
    await within(dialog).findByText(/Prihlásenie do Hermesu vypršalo/);
    expect(tile(dialog, 'Hermes').textContent).toBe('HermesTreba sa prihlásiť');
    expect(actionIn(dialog, 'Prihlásiť Hermes')).toBeDefined();

    write(dialog, TEXT);
    tap(tile(dialog, 'Paperclip'));
    await within(dialog).findByText(/Paperclip teraz neodpovedá/);
    app.work.targets = newWorkFixture().work.targets;
    tap(actionIn(dialog, 'Skúsiť znova'));
    await waitForTargets(dialog, 'Firma');
    expect(textOf(dialog).value).toBe(TEXT);
  });
});

describe('starting work with an agent', () => {
  it('creates a Paperclip task and opens it in Relay', async () => {
    app.show();
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Firma');
    expect(actionIn(dialog, 'Zadať úlohu').disabled).toBe(true);
    pick(dialog, 'Firma', 'Druhá firma');
    expect(pickedIn(dialog, 'Agent')).toBe('Analytik');
    write(dialog, TEXT);
    await tapWhenReady(dialog, 'Zadať úlohu');

    await waitFor(() => {
      expect(useUiStore.getState()).toMatchObject({
        overlay: null,
        folder: agentRunFolder(PAPERCLIP_WORK),
      });
    });
    expect(app.work.writes.start.map(({ work }) => work)).toEqual([
      {
        source: 'paperclip',
        companyId: OTHER_COMPANY,
        agentId: ANALYST,
        text: TEXT,
        files: [],
      },
    ]);
    const next = await openDialog();
    await waitForTargets(next, 'Firma');
    expect(pickedIn(next, 'Firma')).toBe('Druhá firma');
    expect(textOf(next).value).toBe('');
  });

  it('starts a Hermes conversation with the shortcut', async () => {
    app.work.started = { status: 'done', value: HERMES_WORK };
    app.show();
    const dialog = await openDialog('hermes');
    await waitForTargets(dialog, 'Profil');
    pick(dialog, 'Profil', 'Výskum');
    write(dialog, TEXT);
    press(textOf(dialog), { key: 'Enter' });
    press(textOf(dialog), { key: 'Enter', metaKey: true, repeat: true });
    expect(app.work.writes.start).toEqual([]);
    press(textOf(dialog), { key: 'Enter', ctrlKey: true });

    await waitFor(() => {
      expect(useUiStore.getState().folder).toEqual(agentRunFolder(HERMES_WORK));
    });
    expect(app.work.writes.start[0]?.work).toMatchObject({ source: 'hermes', profile: 'vyskum' });
  });

  it('marks a paused agent and says when the work starts', async () => {
    app.show();
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Agent');
    expect(pickedIn(dialog, 'Agent')).toBe('Redaktor');
    within(dialog).getByText(/agent sa do nej hneď pustí/);
    pick(dialog, 'Agent', 'Tester');

    within(dialog).getByText(/agent je pozastavený/);
    expect(within(dialog).queryByText(/hneď pustí/)).toBeNull();
  });

  it('keeps the text when the target changes or the dialog closes by mistake', async () => {
    app.show();
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Firma');
    write(dialog, TEXT);
    tap(tile(dialog, 'Hermes'));
    expect(textOf(dialog).value).toBe(TEXT);
    press(textOf(dialog), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    expect(textOf(await openDialog()).value).toBe(TEXT);
  });

  it('sends one request for a double click', async () => {
    app.show();
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Firma');
    write(dialog, TEXT);
    const start = actionIn(dialog, 'Zadať úlohu');
    start.click();
    start.click();

    await waitFor(() => {
      expect(useUiStore.getState().overlay).toBeNull();
    });
    expect(app.work.writes.start).toHaveLength(1);
    expect(app.work.writes.start[0]?.work).toMatchObject({ companyId: COMPANY, agentId: WRITER });
  });

  it.each([
    ['Hermes', 'hermes', 'Profil', 'Začať rozhovor'],
    ['Paperclip', 'paperclip', 'Firma', 'Zadať úlohu'],
  ] as const)(
    'does not make another attempt for %s from the second half of a double click',
    async (_, source, field, action) => {
      app.show();
      const dialog = await openDialog(source);
      await waitForTargets(dialog, field);
      write(dialog, TEXT);
      app.work.refusedStart = { code: 'validation_failed', message: 'Zadanie odmietnuté.' };
      fireEvent.click(actionIn(dialog, action), { detail: 1 });
      await within(dialog).findByText(/Zadanie odmietnuté/);
      await waitFor(() => {
        expect(actionIn(dialog, action).disabled).toBe(false);
      });
      fireEvent.click(actionIn(dialog, action), { detail: 2 });
      await settled();
      expect(app.work.writes.start).toHaveLength(1);
      fireEvent.click(actionIn(dialog, action), { detail: 1 });

      await waitFor(() => {
        expect(app.work.writes.start).toHaveLength(2);
      });
    },
  );

  it('takes the next press after the shortcut although macOS never releases its Enter', async () => {
    app.show();
    const dialog = await openDialog('paperclip');
    await waitForTargets(dialog, 'Firma');
    write(dialog, TEXT);
    app.work.started = { status: 'uncertain', message: 'Spojenie sa prerušilo.' };
    fireEvent.keyDown(textOf(dialog), { key: 'Enter', metaKey: true });
    await within(dialog).findByText(/Spojenie sa prerušilo/);
    fireEvent.keyUp(textOf(dialog), { key: 'Meta' });
    await settled();
    tap(actionIn(dialog, 'Skontrolovať'));

    await within(dialog).findByRole('button', { name: 'Poslať znova' });
  });
});
