// @vitest-environment jsdom
import './support/node-abort-globals';
import { act, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  attach,
  openDialog,
  press,
  resetNewWork,
  tap,
  textFile,
  textOf,
  tile,
  write,
} from '../../src/renderer/test/support/new-work';
import {
  button,
  choose,
  type LauncherFixture,
  start,
  startLauncherFixture,
} from './support/launcher-app';

const LAUNCH = 't3_thread_launch';
const REFUSED = {
  type: 'tool-error',
  code: 'provider_unavailable',
  message: 'Provider unavailable',
} as const;
const TEXT = 'Pridaj export objednávok do CSV.';
const FILE = 'ponuka.txt';

let app: LauncherFixture;

const openThreadPane = async (): Promise<HTMLElement> => {
  const dialog = await openDialog('t3');
  await within(dialog).findByRole('option', { name: 'Iba skontrolovať' });
  choose(dialog, 'Projekt', 'Ukážkový projekt');
  return dialog;
};

const openWithFile = async (): Promise<HTMLElement> => {
  const agents = await openDialog('hermes');
  attach(agents, [textFile(FILE)]);
  await within(agents).findByText(FILE);
  tap(tile(agents, 'T3 Code'));
  await within(agents).findByRole('option', { name: 'Iba skontrolovať' });
  choose(agents, 'Projekt', 'Ukážkový projekt');
  write(agents, TEXT);
  within(agents).getByText(/Zostanú tu pre Hermes a Paperclip/);
  return agents;
};

const expectOnlyFileKept = async (dialog: HTMLElement): Promise<void> => {
  press(dialog, { key: 'Escape' });
  const next = await openDialog();
  tap(tile(next, 'Hermes'));
  await within(next).findByText(FILE);
  expect(textOf(next).value).toBe('');
};

beforeEach(async () => {
  resetNewWork();
  app = await startLauncherFixture();
  await app.harness.signIn();
});

afterEach(async () => {
  resetNewWork();
  await app.close();
});

describe('what stays after work for T3 Code', () => {
  it('keeps the files it did not send after a started thread', async () => {
    await app.show();
    const dialog = await openWithFile();
    await start(dialog);
    await within(dialog).findByText(/Vlákno beží/);

    await expectOnlyFileKept(dialog);
  });

  it('keeps them also when the thread is confirmed by a later check', async () => {
    app.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 2 });
    await app.show();
    const dialog = await openWithFile();
    await start(dialog);
    await within(dialog).findByText(/Najprv to skontroluj/);
    app.harness.clock.advance(1000);
    act(() => {
      fireEvent.click(button(dialog, 'Skontrolovať'));
    });
    await within(dialog).findByText('Vlákno z tohto zadania už beží.');

    await expectOnlyFileKept(dialog);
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
});
