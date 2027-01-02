// @vitest-environment jsdom
import './support/node-abort-globals';
import { act, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  openDialog,
  press,
  resetNewWork,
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
import { button, type LauncherFixture, start, startLauncherFixture } from './support/launcher-app';
import { LAUNCH, openThreadPane, TEXT } from './support/new-work-thread';

const REFUSED = {
  type: 'tool-error',
  code: 'provider_unavailable',
  message: 'Provider unavailable',
} as const;

let app: LauncherFixture;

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
