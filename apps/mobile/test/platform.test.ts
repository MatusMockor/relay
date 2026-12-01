import { App as CapacitorApp } from '@capacitor/app';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CapacitorMobilePlatform } from '../src/platform/CapacitorMobilePlatform';
import { isExternalUrl } from '../src/platform/external-url';

const sendToBackground = (): void => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
};

const whenRegistered = async (): Promise<void> => {
  const probe = await CapacitorApp.addListener('resume', () => undefined);
  await probe.remove();
};

describe('external links', () => {
  it.each(['http://relay.app', 'https://relay.app/a?b=c', 'HTTPS://relay.app', 'mailto:a@b.sk'])(
    'accepts %s',
    (url) => {
      expect(isExternalUrl(url)).toBe(true);
    },
  );

  it.each([
    '',
    '/settings',
    'relay.app',
    '//relay.app',
    'https://',
    'httpsx://relay.app',
    'javascript:alert(1)',
    'data:text/html,x',
    'file:///etc/hosts',
    'capacitor://localhost',
    'tel:+421900000000',
  ])('ignores %s', (url) => {
    expect(isExternalUrl(url)).toBe(false);
  });

  it('opens only accepted links outside the app', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const platform = new CapacitorMobilePlatform();
    platform.openExternal('javascript:alert(1)');
    platform.openExternal('https://relay.app');
    expect(open.mock.calls).toEqual([['https://relay.app', '_blank', 'noopener']]);
  });
});

describe('background listener', () => {
  afterEach(async () => {
    await CapacitorApp.removeAllListeners();
  });

  it('reports the app going to the background until it is unsubscribed', async () => {
    const listener = vi.fn();
    const unsubscribe = new CapacitorMobilePlatform().onBackground(listener);
    await whenRegistered();
    sendToBackground();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    sendToBackground();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('stays unsubscribed when the registration finishes later', async () => {
    const listener = vi.fn();
    const kept = vi.fn();
    const platform = new CapacitorMobilePlatform();
    platform.onBackground(listener)();
    platform.onBackground(kept);
    await whenRegistered();
    sendToBackground();
    expect(kept).toHaveBeenCalledTimes(1);
    expect(listener).not.toHaveBeenCalled();
  });
});
