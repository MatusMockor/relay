// @vitest-environment jsdom
import './support/node-abort-globals';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetStores } from '../../src/renderer/test/support/render-app';
import {
  button,
  choose,
  click,
  type LauncherFixture,
  launchFromMail,
  start,
  startLauncherFixture,
} from './support/launcher-app';

const LAUNCH = 't3_thread_launch';

let app: LauncherFixture;

beforeEach(async () => {
  resetStores();
  app = await startLauncherFixture();
  await app.harness.signIn();
});

afterEach(async () => {
  resetStores();
  await app.close();
});

describe('Odovzdať agentovi after an uncertain, refused or earlier launch', () => {
  it('verifies an unconfirmed launch instead of starting another thread', async () => {
    app.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 2 });
    await app.show();
    const dialog = await launchFromMail();
    await start(dialog);

    expect((await within(dialog).findByRole('alert')).textContent).toContain(
      'Toto zadanie možno už beží',
    );
    expect(within(dialog).queryByRole('button', { name: 'Spustiť' })).toBeNull();
    act(() => {
      fireEvent.keyDown(within(dialog).getByLabelText('Čo spraviť'), {
        key: 'Enter',
        metaKey: true,
      });
    });
    click(button(dialog, 'Overiť znova'));

    await within(dialog).findByText('Z tejto správy už vzniklo vlákno.');
    expect(button(dialog, 'Otvoriť vlákno')).toBeDefined();
    expect(button(dialog, 'Spustiť ďalšie')).toBeDefined();
    expect(app.t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('asks about the unconfirmed launch again when the mail is reopened', async () => {
    app.t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 4 });
    await app.show();
    const first = await launchFromMail();
    await start(first);
    await within(first).findByRole('button', { name: 'Overiť znova' });
    click(button(first, 'Zavrieť'));
    app.harness.clock.advance(1000);

    const second = await launchFromMail();
    await within(second).findByRole('button', { name: 'Overiť znova' });
    choose(second, 'Čo spraviť', 'Navrhnúť opravu');
    await start(second, 'Spustiť aj tak');

    await within(second).findByText(/Vlákno beží v projekte/);
    expect(app.t3.threads).toHaveLength(2);
  });

  it('links the earlier thread and starts another only on request', async () => {
    await app.show();
    const first = await launchFromMail();
    await start(first);
    await within(first).findByText(/Vlákno beží/);
    click(button(first, 'Zavrieť'));

    const second = await launchFromMail();
    await within(second).findByText('Z tejto správy už vzniklo vlákno.');
    act(() => {
      fireEvent.keyDown(within(second).getByLabelText('Čo spraviť'), {
        key: 'Enter',
        metaKey: true,
      });
    });
    click(button(second, 'Otvoriť vlákno'));
    expect(app.opened[0]).toContain(encodeURIComponent(app.t3.threads[0]?.threadId ?? '-'));
    expect(within(second).queryByRole('button', { name: 'Spustiť' })).toBeNull();
    expect(app.t3.threads).toHaveLength(1);

    await start(second, 'Spustiť ďalšie');
    await within(second).findByText(/Vlákno beží/);
    expect(app.t3.threads).toHaveLength(2);
  });

  it('keeps the form after a refused launch so that the choice can change', async () => {
    app.t3.failNext(LAUNCH, {
      type: 'tool-error',
      code: 'provider_unavailable',
      message: 'Provider unavailable',
    });
    await app.show();
    const dialog = await launchFromMail();
    await start(dialog);

    expect((await within(dialog).findByRole('alert')).textContent).toContain('Vlákno');
    choose(dialog, 'Čo spraviť', 'Navrhnúť opravu');
    await start(dialog);

    await within(dialog).findByText(/Vlákno beží/);
    expect(app.t3.threads).toHaveLength(1);
  });

  it('tells the result in a toast when the dialog was closed during the launch', async () => {
    app.t3.failNext(LAUNCH, { type: 'delay', milliseconds: 100 });
    await app.show();
    const dialog = await launchFromMail();
    await start(dialog);
    click(button(dialog, 'Zavrieť'));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText('Vlákno beží v projekte Ukážkový projekt.')).toBeDefined();
  });
});
