import { EventHub } from '@relay/local-runtime';
import type { RealtimeEvent } from '@relay/shared/realtime';
import type { MenuItemConstructorOptions } from 'electron';
import { describe, expect, it } from 'vitest';
import {
  buildAppMenuTemplate,
  CHECK_FOR_UPDATES_ID,
  COMPOSE_ID,
  SYNC_MAIL_ID,
} from '../../src/main/native/app-menu-template';
import { totalUnread } from '../../src/main/native/account-overview';
import { AccountOverviewUpdater } from '../../src/main/native/account-overview-updater';
import { fitWindowState, MIN_WINDOW_SIZE } from '../../src/main/native/window-bounds';
import { withUnread } from './support/account-overviews';
import { ManualTime } from './support/manual-time';
import { createTestLogger } from './support/memory-log-sink';
import { thread, upserted } from './support/thread-events';

const display = { x: 0, y: 0, width: 1920, height: 1080 };

describe('fitWindowState', () => {
  it('keeps saved bounds that are visible on a display', () => {
    const state = { x: 100, y: 80, width: 1200, height: 800, maximized: true };
    expect(fitWindowState(state, [display])).toEqual(state);
  });

  it('moves a window whose title bar is above the display back to the display top', () => {
    const second = { x: 1920, y: 0, width: 1920, height: 1080 };
    expect(
      fitWindowState({ x: 2000, y: -300, width: 1200, height: 800, maximized: false }, [
        display,
        second,
      ]),
    ).toEqual({ x: 2000, y: 0, width: 1200, height: 800, maximized: false });
  });

  it('drops the position when the window would be off screen and clamps the size', () => {
    expect(
      fitWindowState({ x: 4000, y: 80, width: 2560, height: 1440, maximized: false }, [display]),
    ).toEqual({ width: 1920, height: 1080, maximized: false });
  });

  it('lets a window be 720 px wide and restores that width', () => {
    const state = { x: 100, y: 80, width: 728, height: 700, maximized: false };
    expect(MIN_WINDOW_SIZE.width).toBe(720);
    expect(fitWindowState(state, [display])).toEqual(state);
  });

  it('widens a saved window that is smaller than the smallest allowed one', () => {
    expect(
      fitWindowState({ x: 100, y: 80, width: 500, height: 400, maximized: false }, [display]),
    ).toEqual({ x: 100, y: 80, ...MIN_WINDOW_SIZE, maximized: false });
  });
});

describe('buildAppMenuTemplate', () => {
  const roles = (template: ReturnType<typeof buildAppMenuTemplate>, label: string) => {
    const menu = template.find((item) => item.label === label);
    const submenu = Array.isArray(menu?.submenu) ? menu.submenu : [];
    return submenu.map((item) => item.role).filter((role) => role !== undefined);
  };

  it('keeps Cmd+0 free for selecting all accounts', () => {
    const template = buildAppMenuTemplate({
      platform: 'darwin',
      appName: 'Relay',
      isDevelopment: false,
      onCompose: () => undefined,
      onSyncMail: () => undefined,
      onCheckForUpdates: () => undefined,
    });
    const items = template.flatMap((item) => (Array.isArray(item.submenu) ? item.submenu : []));
    const resetZoom = items.find((item) => item.role === 'resetZoom');
    expect(resetZoom?.accelerator).toBe('CmdOrCtrl+Shift+0');
  });

  it('starts with the app menu on macOS and has the standard edit shortcuts', () => {
    const template = buildAppMenuTemplate({
      platform: 'darwin',
      appName: 'Relay',
      isDevelopment: false,
      onCompose: () => undefined,
      onSyncMail: () => undefined,
      onCheckForUpdates: () => undefined,
    });
    expect(template[0]?.label).toBe('Relay');
    expect(roles(template, 'Súbor')).toEqual(['close']);
    expect(roles(template, 'Upraviť')).toEqual([
      'undo',
      'redo',
      'cut',
      'copy',
      'paste',
      'pasteAndMatchStyle',
      'delete',
      'selectAll',
    ]);
    expect(roles(template, 'Zobraziť')).not.toContain('toggleDevTools');
  });

  it('uses a file menu with quit on Linux and exposes dev tools in development', () => {
    const template = buildAppMenuTemplate({
      platform: 'linux',
      appName: 'Relay',
      isDevelopment: true,
      onCompose: () => undefined,
      onSyncMail: () => undefined,
      onCheckForUpdates: () => undefined,
    });
    expect(roles(template, 'Súbor')).toEqual(['quit']);
    expect(roles(template, 'Upraviť')).toContain('selectAll');
    expect(roles(template, 'Zobraziť')).toContain('toggleDevTools');
  });

  const submenuOf = (template: ReturnType<typeof buildAppMenuTemplate>, label: string) => {
    const menu = template.find((item) => item.label === label);
    return Array.isArray(menu?.submenu) ? menu.submenu : [];
  };

  const press = (item: MenuItemConstructorOptions | undefined): void => {
    expect(item?.click).toBeTypeOf('function');
    if (item?.click === undefined) {
      return;
    }
    Reflect.apply(item.click, undefined, []);
  };

  const menuWithCheck = (platform: NodeJS.Platform) => {
    const calls = { count: 0, compose: 0 };
    const template = buildAppMenuTemplate({
      platform,
      appName: 'Relay',
      isDevelopment: false,
      onCompose: () => {
        calls.compose += 1;
      },
      onSyncMail: () => undefined,
      onCheckForUpdates: () => {
        calls.count += 1;
      },
    });
    return { template, calls };
  };

  it('offers the update check right under About on macOS', () => {
    const { template, calls } = menuWithCheck('darwin');
    const items = submenuOf(template, 'Relay');
    expect(items[0]?.role).toBe('about');
    const check = items[1];
    expect(check?.id).toBe(CHECK_FOR_UPDATES_ID);
    expect(check?.label).toBe('Skontrolovať aktualizácie…');
    press(check);
    expect(calls.count).toBe(1);
    expect(submenuOf(template, 'Súbor').some((item) => item.id === CHECK_FOR_UPDATES_ID)).toBe(
      false,
    );
  });

  it('offers the update check above quit in the Linux file menu', () => {
    const { template, calls } = menuWithCheck('linux');
    const items = submenuOf(template, 'Súbor');
    expect(items.map((item) => item.id ?? item.role ?? item.type)).toEqual([
      COMPOSE_ID,
      'separator',
      CHECK_FOR_UPDATES_ID,
      'separator',
      'quit',
    ]);
    press(items.find((item) => item.id === CHECK_FOR_UPDATES_ID));
    expect(calls.count).toBe(1);
  });

  it.each(['darwin', 'linux', 'win32'] as const)(
    'starts the file menu with a new message on CmdOrCtrl+N on %s',
    (platform) => {
      const { template, calls } = menuWithCheck(platform);
      const compose = submenuOf(template, 'Súbor')[0];
      expect(compose).toMatchObject({
        id: COMPOSE_ID,
        label: 'Nová správa',
        accelerator: 'CmdOrCtrl+N',
      });
      press(compose);
      expect(calls).toEqual({ count: 0, compose: 1 });
    },
  );

  it.each(['darwin', 'linux'] as const)('uses every shortcut only once on %s', (platform) => {
    const { template } = menuWithCheck(platform);
    const shortcuts = template
      .flatMap((menu) => (Array.isArray(menu.submenu) ? menu.submenu : []))
      .flatMap((item) => (item.accelerator === undefined ? [] : [item.accelerator]));
    expect(new Set(shortcuts).size).toBe(shortcuts.length);
  });

  it.each(['darwin', 'linux'] as const)(
    'reserves CmdOrCtrl+R for mail sync on %s in development',
    (platform) => {
      const template = buildAppMenuTemplate({
        platform,
        appName: 'Relay',
        isDevelopment: true,
        onCompose: () => undefined,
        onSyncMail: () => undefined,
        onCheckForUpdates: () => undefined,
      });
      const view = submenuOf(template, 'Zobraziť');
      expect(view.filter((item) => item.accelerator === 'CmdOrCtrl+R')).toEqual([
        expect.objectContaining({ id: SYNC_MAIL_ID }),
      ]);
      expect(view.find((item) => item.role === 'reload')?.accelerator).toBe('CmdOrCtrl+Shift+R');
    },
  );
});

describe('AccountOverviewUpdater', () => {
  it('reloads the account overview once per burst of thread events', async () => {
    const time = new ManualTime();
    const hub = new EventHub<RealtimeEvent>();
    let unread = 3;
    let counts = 0;
    const badges: number[] = [];
    const updater = new AccountOverviewUpdater({
      hub,
      source: {
        load: () => {
          counts += 1;
          return Promise.resolve(withUnread(unread));
        },
      },
      view: { show: (accounts) => badges.push(totalUnread(accounts)) },
      timers: time,
      logger: createTestLogger().logger,
      debounceMs: 200,
    });
    updater.start();
    await time.advance(0);
    unread = 5;
    hub.publish(upserted(thread('a', '2026-11-15T08:01:00.000Z')));
    hub.publish(upserted(thread('b', '2026-11-15T08:01:00.000Z')));
    await time.advance(200);
    expect(badges).toEqual([3, 5]);
    expect(counts).toBe(2);
    updater.stop();
  });
});
