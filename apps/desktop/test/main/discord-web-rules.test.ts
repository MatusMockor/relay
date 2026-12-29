import {
  DiscordWebBoundsSchema,
  DiscordWebTargetSchema,
  discordWebUrl,
  isDiscordWebOrigin,
} from '@relay/shared/ipc';
import { describe, expect, it } from 'vitest';
import { toViewBounds } from '../../src/main/discord-web/discord-web-bounds';
import { routeDiscordNavigation } from '../../src/main/discord-web/discord-web-navigation';
import {
  allowsDiscordPermission,
  type DiscordPermissionSession,
  guardDiscordPermissions,
} from '../../src/main/discord-web/discord-web-permissions';
import { FakeDiscordContents, RecordingBrowser } from './support/discord-web-doubles';

const SERVER = '123456789012345678';
const CHANNEL = '876543210987654321';

describe('Discord web address', () => {
  it('builds the address from a server and an optional channel', () => {
    expect(discordWebUrl({ serverId: SERVER, channelId: CHANNEL })).toBe(
      `https://discord.com/channels/${SERVER}/${CHANNEL}`,
    );
    expect(discordWebUrl({ serverId: SERVER, channelId: null })).toBe(
      `https://discord.com/channels/${SERVER}`,
    );
  });

  it.each(['@me', '', '123', '../../login', `${SERVER}/1`, `${SERVER}\n`, 'https://evil.example'])(
    'rejects %j as an id',
    (id) => {
      expect(DiscordWebTargetSchema.safeParse({ serverId: id, channelId: null }).success).toBe(
        false,
      );
      expect(DiscordWebTargetSchema.safeParse({ serverId: SERVER, channelId: id }).success).toBe(
        false,
      );
    },
  );

  it.each([
    ['https://discord.com/login', true],
    ['https://discord.com', true],
    ['http://discord.com/', false],
    ['https://discord.com:8443/', false],
    ['https://ptb.discord.com/', false],
    ['https://discord.com.evil.example/', false],
    ['https://discord.com@evil.example/', false],
    ['blob:https://evil.example/1', false],
    ['', false],
  ])('recognises the origin of %s: %s', (url, expected) => {
    expect(isDiscordWebOrigin(url)).toBe(expected);
  });
});

describe('Discord web navigation', () => {
  const setup = () => {
    const contents = new FakeDiscordContents();
    const browser = new RecordingBrowser();
    routeDiscordNavigation(contents, browser);
    return { contents, browser };
  };

  it.each(['will-navigate', 'will-redirect'] as const)(
    'keeps only Discord in the main frame on %s',
    (event) => {
      const { contents, browser } = setup();
      expect(contents.navigate(event, 'https://discord.com/login')).toBe(false);
      expect(contents.navigate(event, 'https://example.com/a')).toBe(true);
      expect(contents.navigate(event, 'file:///etc/passwd')).toBe(true);
      expect(contents.navigate(event, 'discord://app')).toBe(true);
      expect(browser.opened).toEqual(['https://example.com/a']);
    },
  );

  it('leaves subframes alone so a captcha can load', () => {
    const { contents, browser } = setup();
    expect(contents.navigate('will-redirect', 'https://captcha.example/x', false)).toBe(false);
    expect(browser.opened).toEqual([]);
  });

  it('never opens a window and sends only safe links to the browser', () => {
    const { contents, browser } = setup();
    ['https://example.com/', 'about:blank', 'javascript:alert(1)', 'slack://open'].forEach(
      (url) => {
        expect(contents.windowOpen(url)).toBe('deny');
      },
    );
    expect(browser.opened).toEqual(['https://example.com/']);
  });
});

type RequestHandler = Parameters<DiscordPermissionSession['setPermissionRequestHandler']>[0];
type CheckHandler = Parameters<DiscordPermissionSession['setPermissionCheckHandler']>[0];

class FakeSession implements DiscordPermissionSession {
  private request: RequestHandler = () => undefined;
  private check: CheckHandler = () => true;

  setPermissionRequestHandler(handler: RequestHandler): void {
    this.request = handler;
  }

  setPermissionCheckHandler(handler: CheckHandler): void {
    this.check = handler;
  }

  asks(permission: string, requestingUrl: string): boolean | null {
    let answer: boolean | null = null;
    this.request(
      null,
      permission,
      (granted) => {
        answer = granted;
      },
      { requestingUrl },
    );
    return answer;
  }

  checks(permission: string, origin: string, embeddingOrigin?: string): boolean {
    return this.check(
      null,
      permission,
      origin,
      embeddingOrigin === undefined ? {} : { embeddingOrigin },
    );
  }
}

describe('Discord web permissions', () => {
  it('follows the notification switch without a new session', () => {
    const session = new FakeSession();
    let notifications = false;
    guardDiscordPermissions(session, () => notifications);
    expect(session.asks('notifications', 'https://discord.com/channels/1')).toBe(false);
    expect(session.checks('notifications', 'https://discord.com/')).toBe(false);
    notifications = true;
    expect(session.asks('notifications', 'https://discord.com/channels/1')).toBe(true);
    expect(session.checks('notifications', 'https://discord.com/')).toBe(true);
    expect(session.checks('notifications', 'https://discord.com/', 'https://evil.example/')).toBe(
      false,
    );
  });

  it.each([
    'media',
    'display-capture',
    'clipboard-read',
    'geolocation',
    'openExternal',
    'fullscreen',
    'fileSystem',
    'hid',
    'unknown',
  ])('denies %s', (permission) => {
    const session = new FakeSession();
    guardDiscordPermissions(session, () => true);
    expect(session.asks(permission, 'https://discord.com/')).toBe(false);
    expect(session.checks(permission, 'https://discord.com/')).toBe(false);
  });

  it('allows a sanitized clipboard write only for Discord', () => {
    const query = { permission: 'clipboard-sanitized-write', notificationsEnabled: true };
    expect(allowsDiscordPermission({ ...query, requestingUrl: 'https://discord.com/' })).toBe(true);
    expect(allowsDiscordPermission({ ...query, requestingUrl: 'https://evil.example/' })).toBe(
      false,
    );
    expect(allowsDiscordPermission({ ...query, requestingUrl: '' })).toBe(false);
  });
});

describe('Discord web bounds', () => {
  it('scales CSS pixels by the window zoom and never leaves the placeholder', () => {
    const bounds = { x: 232.5, y: 48, width: 700.25, height: 500 };
    expect(toViewBounds(bounds, 1)).toEqual({ x: 233, y: 48, width: 699, height: 500 });
    expect(toViewBounds(bounds, 1.2)).toEqual({ x: 279, y: 58, width: 840, height: 599 });
    expect(toViewBounds({ x: 10.4, y: 10.4, width: 0.2, height: 0 }, 1)).toEqual({
      x: 11,
      y: 11,
      width: 0,
      height: 0,
    });
  });

  it('refuses bounds outside of the window range', () => {
    const bounds = { x: 0, y: 0, width: 10, height: 10 };
    expect(DiscordWebBoundsSchema.safeParse(bounds).success).toBe(true);
    [-1, Number.NaN, Number.POSITIVE_INFINITY, 1e9].forEach((x) => {
      expect(DiscordWebBoundsSchema.safeParse({ ...bounds, x }).success).toBe(false);
    });
  });
});
