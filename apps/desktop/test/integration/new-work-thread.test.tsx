// @vitest-environment jsdom
import './support/node-abort-globals';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  openDialog,
  press,
  resetNewWork,
  restartRelay,
  tap,
  textOf,
  tile,
  write,
} from '../../src/renderer/test/support/new-work';
import {
  newWork,
  startAnew,
  writeText,
} from '../../src/renderer/src/features/new-work/state/new-work-store';
import { PAIRING_CODE } from '../main/support/launcher-harness';
import {
  button,
  choose,
  type LauncherFixture,
  start,
  startLauncherFixture,
} from './support/launcher-app';

const LAUNCH = 't3_thread_launch';
const LOOKUP = 't3_thread_list';
const REFUSED = {
  type: 'tool-error',
  code: 'provider_unavailable',
  message: 'Provider unavailable',
} as const;
const TEXT = 'Pridaj export objednávok do CSV.';

let app: LauncherFixture;

const openThreadPane = async (): Promise<HTMLElement> => {
  const dialog = await openDialog('t3');
  await within(dialog).findByRole('option', { name: 'Iba skontrolovať' });
  choose(dialog, 'Projekt', 'Ukážkový projekt');
  return dialog;
};

beforeEach(async () => {
  resetNewWork();
  app = await startLauncherFixture();
});

afterEach(async () => {
  resetNewWork();
  await app.close();
});

describe('new work in T3 Code', () => {
  it('starts a thread from the typed instruction and links to it', async () => {
    await app.harness.signIn();
    await app.show();
    const dialog = await openThreadPane();
    expect(button(dialog, 'Spustiť').disabled).toBe(true);
    write(dialog, TEXT);
    await start(dialog);
    await within(dialog).findByText(/Vlákno beží v projekte Ukážkový projekt/);

    expect(app.t3.threads).toHaveLength(1);
    expect(app.t3.threads[0]?.message).toContain(`Zadanie od používateľa:\n${TEXT}`);
    tap(button(dialog, 'Otvoriť vlákno'));
    expect(app.opened[0]).toContain(encodeURIComponent(app.t3.threads[0]?.threadId ?? '-'));

    const next = await openDialog();
    expect(tile(next, 'T3 Code').getAttribute('aria-checked')).toBe('true');
    expect(textOf(next).value).toBe('');
  });

  it('starts once when the shortcut is pressed twice', async () => {
    await app.harness.signIn();
    await app.show();
    const dialog = await openThreadPane();
    write(dialog, TEXT);
    await waitFor(() => {
      expect(button(dialog, 'Spustiť').disabled).toBe(false);
    });
    press(textOf(dialog), { key: 'Enter', metaKey: true });
    press(textOf(dialog), { key: 'Enter', metaKey: true });

    await within(dialog).findByText(/Vlákno beží/);
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('signs in right in the dialog and keeps the text', async () => {
    await app.show();
    const dialog = await openDialog('t3');
    await within(dialog).findByText(/Relay ešte nie je prihlásený do T3 Code/);
    await waitFor(() => {
      expect(tile(dialog, 'T3 Code').textContent).toBe('T3 CodePripojiť');
    });
    write(dialog, TEXT);
    app.t3.addPairingCode(PAIRING_CODE);
    act(() => {
      fireEvent.change(within(dialog).getByLabelText('Adresa T3 servera'), {
        target: { value: app.t3.mcpUrl },
      });
      fireEvent.change(within(dialog).getByLabelText('Párovací kód'), {
        target: { value: PAIRING_CODE },
      });
    });
    tap(button(dialog, 'Prihlásiť'));

    await within(dialog).findByRole('option', { name: 'Iba skontrolovať' });
    expect(textOf(dialog).value).toBe(TEXT);
    expect(app.t3.threads).toHaveLength(0);
  });

  it('checks an unconfirmed thread after a restart instead of starting another', async () => {
    await app.harness.signIn();
    app.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 2 });
    await app.show();
    const dialog = await openThreadPane();
    write(dialog, TEXT);
    await start(dialog);
    await within(dialog).findByText(/T3 Code nepotvrdil, či vlákno vzniklo/);
    expect(within(dialog).queryByRole('button', { name: 'Poslať znova' })).toBeNull();
    press(textOf(dialog), { key: 'Enter', metaKey: true });
    press(textOf(dialog), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    app.harness.clock.advance(1000);
    act(restartRelay);

    const reopened = await openDialog();
    await within(reopened).findByText('Vlákno z tohto zadania už beží.');
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(1);
    expect(app.t3.threads).toHaveLength(1);
  });

  it('keeps the instruction locked when the lookup of its thread needs a sign-in', async () => {
    await app.harness.signIn();
    app.t3.failNext(LAUNCH, { type: 'drop-after-run' });
    app.t3.failNext(LOOKUP, { type: 'http-status', status: 401, run: false });
    await app.show();
    const dialog = await openThreadPane();
    write(dialog, TEXT);
    await start(dialog);
    await within(dialog).findByText(/Po prihlásení sa to dá skontrolovať/);
    expect(textOf(dialog).readOnly).toBe(true);
    press(textOf(dialog), { key: 'Escape' });
    await app.harness.signIn();

    const reopened = await openDialog();
    await within(reopened).findByText(/Relay sa odvtedy prihlásil nanovo/);
    expect(textOf(reopened).readOnly).toBe(true);
    expect(textOf(reopened).value).toBe(TEXT);
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('never takes the thread of the earlier text for the edited one', async () => {
    await app.harness.signIn();
    app.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 2 });
    await app.show();
    const dialog = await openThreadPane();
    write(dialog, TEXT);
    await start(dialog);
    await within(dialog).findByText(/Najprv to skontroluj/);
    const { writingId } = newWork();
    window.localStorage.setItem(
      'relay.new-work.draft',
      JSON.stringify({ text: TEXT, writingId, attempt: null }),
    );
    press(textOf(dialog), { key: 'Escape' });
    act(restartRelay);
    const reopened = await openThreadPane();
    write(reopened, 'Upravené zadanie.');
    await start(reopened);

    await within(reopened).findByText('Vlákno beží v projekte Ukážkový projekt.');
    expect(app.t3.threads).toHaveLength(2);
    expect(app.t3.threads[1]?.message).toContain('Upravené zadanie.');
  });

  it('sends the same launch again after a check and never makes a second thread', async () => {
    await app.harness.signIn();
    app.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 6 });
    await app.show();
    const dialog = await openThreadPane();
    choose(dialog, 'Čo spraviť', 'Navrhnúť opravu');
    write(dialog, TEXT);
    await start(dialog);
    await within(dialog).findByText(/Najprv to skontroluj/);
    expect(within(dialog).queryByRole('combobox')).toBeNull();
    within(dialog).getByText(/^Ukážkový projekt · .* · Navrhnúť opravu$/);
    act(restartRelay);
    tap(button(dialog, 'Skontrolovať'));
    await within(dialog).findByText(/Poslať znova je bezpečné/);
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(1);
    await start(dialog, 'Poslať znova');

    await within(dialog).findByText('Vlákno beží v projekte Ukážkový projekt.');
    const [first, second] = app.t3.callsTo(LAUNCH);
    expect(second).toEqual(first);
    expect(app.t3.threads).toHaveLength(1);
  });

  it('says plainly that a new sign-in cannot rule out a second thread', async () => {
    await app.harness.signIn();
    app.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 2 });
    await app.show();
    const dialog = await openThreadPane();
    write(dialog, TEXT);
    await start(dialog);
    await within(dialog).findByText(/Najprv to skontroluj/);
    await app.harness.signIn();
    tap(button(dialog, 'Skontrolovať'));

    await within(dialog).findByText(/„Poslať znova“ vytvorí druhé/);
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('keeps the text when T3 Code refuses the thread', async () => {
    await app.harness.signIn();
    app.t3.failNext(LAUNCH, {
      type: 'tool-error',
      code: 'provider_unavailable',
      message: 'Provider unavailable',
    });
    await app.show();
    const dialog = await openThreadPane();
    write(dialog, TEXT);
    await start(dialog);
    await within(dialog).findByRole('alert');

    expect(textOf(dialog).value).toBe(TEXT);
    await start(dialog);
    await within(dialog).findByText(/Vlákno beží/);
    expect(app.t3.threads).toHaveLength(1);
  });

  it('does not start again from the second half of a double click', async () => {
    await app.harness.signIn();
    app.t3.failNext(LAUNCH, REFUSED);
    await app.show();
    const dialog = await openThreadPane();
    write(dialog, TEXT);
    await waitFor(() => {
      expect(button(dialog, 'Spustiť').disabled).toBe(false);
    });
    fireEvent.click(button(dialog, 'Spustiť'), { detail: 1 });
    await within(dialog).findByRole('alert');
    fireEvent.click(button(dialog, 'Spustiť'), { detail: 2 });

    expect(button(dialog, 'Spustiť').disabled).toBe(false);
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('keeps the first attempt uncertain when the second one is refused', async () => {
    await app.harness.signIn();
    app.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 4 });
    await app.show();
    const dialog = await openThreadPane();
    write(dialog, TEXT);
    await start(dialog);
    await within(dialog).findByText(/Najprv to skontroluj/);
    tap(button(dialog, 'Skontrolovať'));
    await within(dialog).findByText(/Poslať znova je bezpečné/);
    app.t3.failNext(LAUNCH, {
      type: 'tool-error',
      code: 'provider_unavailable',
      message: 'Provider unavailable',
    });
    await start(dialog, 'Poslať znova');

    await within(dialog).findByText(/O prvom pokuse stále nevieme/);
    expect(textOf(dialog).readOnly).toBe(true);
    expect(textOf(dialog).value).toBe(TEXT);
    act(restartRelay);
    tap(button(dialog, 'Skontrolovať'));

    await within(dialog).findByText('Vlákno z tohto zadania už beží.');
    expect(app.t3.threads).toHaveLength(1);
  });

  it('offers a way out of an unconfirmed thread without signing in', async () => {
    window.localStorage.setItem(
      'relay.new-work.draft',
      JSON.stringify({ text: TEXT, writingId: crypto.randomUUID(), attempt: { source: 't3' } }),
    );
    act(restartRelay);
    await app.show();
    const dialog = await openDialog();
    await within(dialog).findByText(/Po prihlásení sa to dá skontrolovať/);
    tap(button(dialog, 'Upraviť ako nové zadanie'));

    expect(textOf(dialog).readOnly).toBe(false);
    expect(textOf(dialog).value).toBe(TEXT);
    expect(tile(dialog, 'Hermes').disabled).toBe(false);
  });

  it('never lets a late answer clear a newer instruction', async () => {
    await app.harness.signIn();
    app.t3.failNext(LAUNCH, { type: 'delay', milliseconds: 100 });
    await app.show();
    const dialog = await openThreadPane();
    write(dialog, TEXT);
    await start(dialog);
    await within(dialog).findByText('Zadávam…');
    act(() => {
      startAnew();
      writeText('Novšie zadanie.');
    });

    await waitFor(() => {
      expect(app.t3.threads).toHaveLength(1);
      expect(newWork().text).toBe('Novšie zadanie.');
    });
    await within(dialog).findByText(/Vlákno beží/);
    expect(newWork().text).toBe('Novšie zadanie.');
  });
});
