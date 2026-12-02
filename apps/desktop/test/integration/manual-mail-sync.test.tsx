// @vitest-environment jsdom
import './support/node-abort-globals';
import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildAppMenuTemplate, SYNC_MAIL_ID } from '../../src/main/native/app-menu-template';
import { MenuCommandRequests } from '../../src/main/native/menu-command-requests';
import { renderApp, resetStores } from '../../src/renderer/test/support/render-app';
import {
  createGreenMailAccount,
  deliverMail,
  type GreenMailAccount,
} from '../main/support/greenmail';
import { seedImapAccount } from '../main/support/seed-account';
import { type DesktopFixture, startDesktop } from './support/desktop-app';

describe('manual mail sync from the desktop menu', () => {
  const menuCommands = new MenuCommandRequests();
  let desktop: DesktopFixture;
  let mailbox: GreenMailAccount;

  beforeEach(async () => {
    resetStores();
    desktop = await startDesktop({ menuCommands, googleConfigured: false });
    mailbox = await createGreenMailAccount();
    await seedImapAccount(desktop.harness.runtime, mailbox);
    await deliverMail(mailbox, {
      from: 'Jana <jana@example.com>',
      subject: 'Stará správa',
      text: 'Správa uložená pred otvorením aplikácie.',
    });
    expect((await desktop.harness.bridge.invoke('local.sync.now', {})).ok).toBe(true);
  });

  afterEach(async () => {
    resetStores();
    await desktop.close();
    await mailbox.remove();
  });

  it('fetches new mail into the open inbox from Cmd+R', async () => {
    renderApp({ platform: desktop.platform });
    const list = await screen.findByRole('listbox', { name: 'Konverzácie' });
    await within(list).findByRole('option', { name: /Stará správa/ });

    await deliverMail(mailbox, {
      from: 'Peter <peter@example.com>',
      subject: 'Nová správa zo synchronizácie',
      text: 'Doručené po otvorení aplikácie.',
    });
    expect(
      within(list).queryByRole('option', { name: /Nová správa zo synchronizácie/ }),
    ).toBeNull();

    const template = buildAppMenuTemplate({
      platform: 'darwin',
      appName: 'Relay',
      isDevelopment: false,
      onCompose: () => undefined,
      onSyncMail: () => {
        menuCommands.request({ command: 'sync-mail' });
      },
      onCheckForUpdates: () => undefined,
    });
    const view = template.find((item) => item.label === 'Zobraziť')?.submenu;
    const item = Array.isArray(view) ? view.find((entry) => entry.id === SYNC_MAIL_ID) : undefined;
    expect(item?.accelerator).toBe('CmdOrCtrl+R');
    const click = item?.click;
    if (click !== undefined) {
      act(() => {
        Reflect.apply(click, undefined, []);
      });
    }

    await within(list).findByRole('option', { name: /Nová správa zo synchronizácie/ });
    expect(screen.getByRole('listbox', { name: 'Konverzácie' })).toBe(list);
    expect(within(list).queryByRole('option', { name: /Stará správa/ })).not.toBeNull();
  });
});
