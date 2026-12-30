// @vitest-environment jsdom
import './support/node-abort-globals';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NEXT } from '../../src/renderer/src/state/folders';
import { setUi, useUiStore } from '../../src/renderer/src/state/ui-store';
import { sidebar } from '../../src/renderer/test/support/task-systems';
import {
  discordDesktops,
  type DiscordDesktop,
  GENERAL,
  GENERAL_URL,
  HELP,
  HELP_URL,
  renderAppWithDiscord,
} from './support/discord-desktop';

describe('opening a Discord shortcut', () => {
  const startDesktop = discordDesktops();

  const startApp = async (): Promise<DiscordDesktop> => {
    const desktop = await startDesktop();
    setUi({ leftUser: true });
    renderAppWithDiscord(desktop);
    await screen.findByRole('listbox', { name: 'Konverzácie' });
    return desktop;
  };

  const unfoldDiscord = async () => {
    const discord = await within(sidebar()).findByRole('button', { name: /^Discord.*Web/ });
    if (discord.getAttribute('aria-expanded') === 'false') {
      fireEvent.click(discord);
    }
  };

  const clickShortcut = async (label: string) => {
    await unfoldDiscord();
    fireEvent.click(await within(sidebar()).findByRole('button', { name: label }));
  };

  const leaveDiscord = async ({ profile }: DiscordDesktop) => {
    fireEvent.click(screen.getByRole('button', { name: 'Späť do Relay' }));
    expect(useUiStore.getState().folder).toEqual(NEXT);
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(false);
    });
  };

  const expectShown = async ({ profile }: DiscordDesktop, loads: readonly string[]) => {
    await waitFor(() => {
      expect(profile.views[0]?.webContents.loads).toEqual(loads);
      expect(profile.views[0]?.visible).toBe(true);
    });
    await act(async () => {
      await new Promise(setImmediate);
    });
    expect(profile.views[0]?.webContents.loads).toEqual(loads);
  };

  it('loads the channel again when the owner picks the same shortcut in the sidebar', async () => {
    const desktop = await startApp();
    await clickShortcut(GENERAL.label);
    await expectShown(desktop, [GENERAL_URL]);

    await clickShortcut(GENERAL.label);
    await expectShown(desktop, [GENERAL_URL, GENERAL_URL]);

    await leaveDiscord(desktop);
    await clickShortcut(GENERAL.label);
    await expectShown(desktop, [GENERAL_URL, GENERAL_URL, GENERAL_URL]);
  });

  it('loads the channel again when the owner picks the same shortcut in the palette', async () => {
    const desktop = await startApp();
    await clickShortcut(GENERAL.label);
    await expectShown(desktop, [GENERAL_URL]);

    act(() => {
      setUi({ overlay: { kind: 'palette' } });
    });
    await waitFor(() => {
      expect(desktop.profile.views[0]?.visible).toBe(false);
    });
    const palette = await screen.findByRole('dialog', { name: 'Príkazy' });
    fireEvent.change(within(palette).getByLabelText('Hľadať príkaz'), {
      target: { value: GENERAL.label },
    });
    fireEvent.click(await within(palette).findByRole('button', { name: /Discord/ }));
    await expectShown(desktop, [GENERAL_URL, GENERAL_URL]);
  });

  it('keeps the last place when the owner comes back through the history', async () => {
    const desktop = await startApp();
    await clickShortcut(GENERAL.label);
    await expectShown(desktop, [GENERAL_URL]);

    await leaveDiscord(desktop);
    fireEvent.click(screen.getByRole('button', { name: 'Späť' }));
    await expectShown(desktop, [GENERAL_URL]);
  });

  it('keeps the last place after settings close and the window is resized', async () => {
    const desktop = await startApp();
    await clickShortcut(GENERAL.label);
    await expectShown(desktop, [GENERAL_URL]);

    act(() => {
      setUi({ overlay: { kind: 'settings', section: 'look', adding: false } });
    });
    await waitFor(() => {
      expect(desktop.profile.views[0]?.visible).toBe(false);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Zavrieť nastavenia' }));
    await expectShown(desktop, [GENERAL_URL]);

    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    await expectShown(desktop, [GENERAL_URL]);
  });

  it('loads the other shortcut when the history leads to it', async () => {
    const desktop = await startApp();
    await clickShortcut(GENERAL.label);
    await expectShown(desktop, [GENERAL_URL]);
    await clickShortcut(HELP.label);
    await expectShown(desktop, [GENERAL_URL, HELP_URL]);

    fireEvent.click(screen.getByRole('button', { name: 'Späť' }));
    await expectShown(desktop, [GENERAL_URL, HELP_URL, GENERAL_URL]);
  });
});
