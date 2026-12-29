// @vitest-environment jsdom
import './support/node-abort-globals';
import { pushLayer } from '@relay/ui';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { toastClearance } from '../../src/renderer/src/features/discord-web/use-toast-clearance';
import { createBrowserPlatform } from '../../src/renderer/src/platform/BrowserPlatform';
import { INBOX } from '../../src/renderer/src/state/folders';
import { setUi, useUiStore } from '../../src/renderer/src/state/ui-store';
import {
  discordDesktops,
  GENERAL_URL,
  HELP,
  HELP_URL,
  openDiscord as open,
} from './support/discord-desktop';

describe('Discord view', () => {
  const startDesktop = discordDesktops();

  it('opens the shortcut and hides the view when the owner leaves', async () => {
    const { platform, profile } = await startDesktop();
    const { unmount, switchTo } = open(platform);
    await waitFor(() => {
      expect(profile.views[0]?.webContents.loads).toEqual([GENERAL_URL]);
    });
    switchTo(HELP);
    await waitFor(() => {
      expect(profile.views[0]?.webContents.loads).toEqual([GENERAL_URL, HELP_URL]);
    });
    expect(profile.views[0]?.visible).toBe(true);
    unmount();
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(false);
    });
    open(platform, HELP);
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
    expect(profile.views).toHaveLength(1);
    expect(profile.views[0]?.webContents.loads).toEqual([GENERAL_URL, HELP_URL]);
  });

  it('hides the view while any layer is open', async () => {
    const { platform, profile } = await startDesktop();
    open(platform);
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
    let close: () => void = () => undefined;
    act(() => {
      close = pushLayer(() => undefined);
    });
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(false);
    });
    expect(screen.getByText('Discord je na chvíľu skrytý')).toBeDefined();
    act(() => {
      close();
    });
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
    expect(profile.views[0]?.webContents.loads).toEqual([GENERAL_URL]);
  });

  it('hides the view while a panel is being resized', async () => {
    const { platform, profile } = await startDesktop();
    open(platform);
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
    document.body.classList.add('rz-drag');
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(false);
    });
    document.body.classList.remove('rz-drag');
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
  });

  it('moves the view with the window and its zoom', async () => {
    const { platform, profile, host } = await startDesktop();
    open(platform);
    await waitFor(() => {
      expect(profile.views[0]?.bounds).not.toBeNull();
    });
    const frame = document.querySelector('.dw-frame');
    expect(frame).not.toBeNull();
    if (frame === null) {
      return;
    }
    frame.getBoundingClientRect = () => new DOMRect(200, 80, 600, 400);
    host.zoom = 1.5;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    await waitFor(() => {
      expect(profile.views[0]?.bounds).toEqual({ x: 300, y: 120, width: 900, height: 600 });
    });
  });

  it('offers another try when the page does not load', async () => {
    const { platform, profile } = await startDesktop();
    open(platform);
    await waitFor(() => {
      expect(profile.views).toHaveLength(1);
    });
    const contents = profile.views[0]?.webContents;
    expect(contents).toBeDefined();
    if (contents === undefined) {
      return;
    }
    contents.nextLoad = () =>
      Promise.reject(Object.assign(new Error('offline'), { code: 'ERR_INTERNET_DISCONNECTED' }));
    fireEvent.click(screen.getByRole('button', { name: 'Načítať znova' }));
    expect(await screen.findByText('Discord sa nepodarilo načítať')).toBeDefined();
    expect(profile.views[0]?.visible).toBe(false);
    contents.nextLoad = () => Promise.resolve();
    fireEvent.click(screen.getByRole('button', { name: 'Skúsiť znova' }));
    await waitFor(() => {
      expect(profile.views[0]?.visible).toBe(true);
    });
  });

  it('keeps the view above a toast of any height', () => {
    expect(toastClearance({ bottom: 800 }, { top: 678, height: 94 })).toBe(130);
    expect(toastClearance({ bottom: 800 }, { top: 772, height: 0 })).toBe(0);
  });

  it('opens the same address in the browser and goes back to Relay', async () => {
    const { platform } = await startDesktop();
    setUi({ folder: { kind: 'view', view: 'drafts' } });
    const { opened } = open(platform);
    fireEvent.click(screen.getByRole('button', { name: 'Otvoriť v prehliadači' }));
    expect(opened).toEqual([GENERAL_URL]);
    fireEvent.click(screen.getByRole('button', { name: 'Späť do Relay' }));
    expect(useUiStore.getState().folder).toEqual(INBOX);
  });

  it('creates no view while the feature is off', async () => {
    const { platform, profile } = await startDesktop(false);
    open(platform);
    expect(await screen.findByText('Discord je vypnutý')).toBeDefined();
    expect(profile.views).toEqual([]);
  });

  it('offers only a link when Relay runs in a browser', () => {
    const { opened } = open(createBrowserPlatform(null));
    fireEvent.click(screen.getByRole('button', { name: 'Otvoriť Discord' }));
    expect(opened).toEqual([GENERAL_URL]);
    expect(screen.queryByRole('button', { name: 'Odhlásiť a zabudnúť' })).toBeNull();
  });
});
