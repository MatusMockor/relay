// @vitest-environment jsdom
import './support/node-abort-globals';
import { AccountIdSchema } from '@relay/shared';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { selectFolder, selectScope } from '../../src/renderer/src/features/mail/navigation';
import { INBOX, NEXT } from '../../src/renderer/src/state/folders';
import { setUi, useUiStore } from '../../src/renderer/src/state/ui-store';
import { gate, settle } from '../../src/renderer/test/features-support';
import { renderApp, resetStores } from '../../src/renderer/test/support/render-app';
import { composeSender, renderTrayDesktop, startTrayDesktop } from './support/tray-desktop';

const WORK = AccountIdSchema.parse('acc-efa');
const FREELANCE = AccountIdSchema.parse('acc-fl');

describe('tray menu commands in the renderer', () => {
  beforeEach(() => {
    resetStores();
  });

  afterEach(() => {
    resetStores();
  });

  it('reports its accounts and active scope to the main process', async () => {
    const { view } = await renderTrayDesktop(startTrayDesktop());
    await waitFor(() => {
      expect(view.accounts().map((account) => account.id)).toContain(FREELANCE);
    });
    expect(view.accounts().find((account) => account.id === FREELANCE)).toMatchObject({
      displayName: 'Freelance',
      email: 'meno@studio.sk',
    });
    expect(view.scope()).toBe('all');
    act(() => {
      selectScope(FREELANCE);
    });
    await waitFor(() => {
      expect(view.scope()).toBe(FREELANCE);
    });
  });

  it('switches to the account picked in the tray and reports it back', async () => {
    const { menuCommands, view } = await renderTrayDesktop(startTrayDesktop());
    act(() => {
      menuCommands.request({ command: 'select-scope', scope: FREELANCE });
    });
    await waitFor(() => {
      expect(useUiStore.getState().scope).toBe(FREELANCE);
    });
    await waitFor(() => {
      expect(view.scope()).toBe(FREELANCE);
    });
  });

  it('shows the inbox of the account picked in the tray while Na rade is on screen', async () => {
    const { menuCommands, view } = await renderTrayDesktop(startTrayDesktop());
    act(() => {
      selectFolder(NEXT);
    });
    act(() => {
      menuCommands.request({ command: 'select-scope', scope: FREELANCE });
    });
    await waitFor(() => {
      expect(useUiStore.getState()).toMatchObject({ scope: FREELANCE, folder: INBOX });
    });
    await waitFor(() => {
      expect(view.scope()).toBe(FREELANCE);
    });
  });

  it('opens a new message over Na rade', async () => {
    const { menuCommands } = await renderTrayDesktop(startTrayDesktop());
    act(() => {
      selectFolder(NEXT);
    });
    act(() => {
      menuCommands.request({ command: 'compose' });
    });
    expect(await screen.findByRole('dialog', { name: 'Nová správa' })).toBeDefined();
    expect(useUiStore.getState().folder).toEqual(NEXT);
  });

  it('says that mail is hidden instead of opening a new message', async () => {
    const desktop = startTrayDesktop();
    await desktop.platform.updateDeviceSettings({ hiddenSources: ['mail'] });
    renderApp({ platform: desktop.platform, folder: NEXT });
    await screen.findByRole('region', { name: 'Na rade' });
    act(() => {
      desktop.menuCommands.request({ command: 'compose' });
    });
    expect(await screen.findByText('Pošta je skrytá, zobrazíš ju v Zdrojoch')).toBeDefined();
    expect(useUiStore.getState().overlay).toBeNull();
  });

  it('does not open a new message in the next session', async () => {
    const { menuCommands, delivered, platform } = startTrayDesktop();
    const reading = gate();
    let held = false;
    const { session } = renderApp({
      platform: {
        ...platform,
        deviceSettings: async () => {
          if (held) {
            await reading.wait();
          }
          return platform.deviceSettings();
        },
      },
    });
    await screen.findByRole('listbox', { name: 'Konverzácie' });
    held = true;
    act(() => {
      menuCommands.request({ command: 'compose' });
    });
    await waitFor(() => {
      expect(delivered).toHaveLength(1);
    });
    held = false;
    act(() => {
      session.goTo('auth');
    });
    await act(() => session.continueOffline());

    reading.open();
    await settle();

    expect(useUiStore.getState().overlay).toBeNull();
  });

  it('opens a new message', async () => {
    const { menuCommands } = await renderTrayDesktop(startTrayDesktop());
    act(() => {
      menuCommands.request({ command: 'compose' });
    });
    await waitFor(() => {
      expect(useUiStore.getState().overlay).toEqual({ kind: 'compose', init: {}, scope: 'all' });
    });
  });

  it('opens the asked settings section and keeps it when a new message is asked', async () => {
    const { menuCommands, delivered } = await renderTrayDesktop(startTrayDesktop());
    const settings = { kind: 'settings', section: 'notifications', adding: false };
    act(() => {
      menuCommands.request({ command: 'open-settings', section: 'notifications' });
    });
    await waitFor(() => {
      expect(useUiStore.getState().overlay).toEqual(settings);
    });
    act(() => {
      menuCommands.request({ command: 'compose' });
    });
    await waitFor(() => {
      expect(delivered).toHaveLength(2);
    });
    expect(useUiStore.getState().overlay).toEqual(settings);
  });

  it('keeps a message being written when the tray asks for settings or compose', async () => {
    const { menuCommands, delivered } = await renderTrayDesktop(startTrayDesktop());
    const writing = { kind: 'compose', init: { subject: 'Rozpísané' }, scope: 'all' } as const;
    act(() => {
      setUi({ overlay: writing });
    });
    act(() => {
      menuCommands.request({ command: 'open-settings', section: 'accounts' });
      menuCommands.request({ command: 'compose' });
    });
    await waitFor(() => {
      expect(delivered).toEqual([
        { command: 'open-settings', section: 'accounts' },
        { command: 'compose' },
      ]);
    });
    expect(useUiStore.getState().overlay).toEqual(writing);
  });

  it('keeps the sender of an open message when the tray switches the account', async () => {
    const { menuCommands } = await renderTrayDesktop(startTrayDesktop());
    act(() => {
      selectScope(WORK);
    });
    act(() => {
      menuCommands.request({ command: 'compose' });
    });
    expect(await composeSender()).toBe('Od: eFabrica, meno@efabrica.sk. Zmeniť účet');
    act(() => {
      menuCommands.request({ command: 'select-scope', scope: FREELANCE });
    });
    await waitFor(() => {
      expect(useUiStore.getState().scope).toBe(FREELANCE);
    });
    expect(await composeSender()).toBe('Od: eFabrica, meno@efabrica.sk. Zmeniť účet');
  });

  it('applies an account and a new message picked before the window listened', async () => {
    const desktop = startTrayDesktop();
    desktop.menuCommands.request({ command: 'select-scope', scope: FREELANCE });
    desktop.menuCommands.request({ command: 'compose' });
    await renderTrayDesktop(desktop);
    await waitFor(() => {
      expect(desktop.delivered).toEqual([
        { command: 'select-scope', scope: FREELANCE },
        { command: 'compose' },
      ]);
    });
    expect(useUiStore.getState().scope).toBe(FREELANCE);
    expect(await composeSender()).toBe('Od: Freelance, meno@studio.sk. Zmeniť účet');
  });

  it('keeps the sender picked when compose was asked even if the account changes before boot ends', async () => {
    const desktop = startTrayDesktop();
    desktop.menuCommands.request({ command: 'select-scope', scope: WORK });
    desktop.menuCommands.request({ command: 'compose' });
    desktop.menuCommands.request({ command: 'select-scope', scope: FREELANCE });
    await renderTrayDesktop(desktop);
    await waitFor(() => {
      expect(desktop.delivered).toHaveLength(3);
    });
    expect(useUiStore.getState().scope).toBe(FREELANCE);
    expect(await composeSender()).toBe('Od: eFabrica, meno@efabrica.sk. Zmeniť účet');
  });
});
