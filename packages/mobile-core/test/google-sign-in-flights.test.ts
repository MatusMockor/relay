import { ManualTime } from '@relay/local-runtime/testing';
import { GOOGLE_SIGN_IN_CANCELLED, googleIosRedirectUri } from '@relay/shared/domain';
import type { MobileGoogleConfig } from '@relay/shared/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MobileGoogleAuthorizer } from '../src/core/mobile-google-authorizer';
import { type CoreHostHarness, startCoreHostHarness } from './support/core-host-harness';
import { HeldAuthBrowser, RecordingTokenEndpoint } from './support/google-services';
import { startPlatformLoop } from './support/platform-loop';
import { createTestPlatform } from './support/platform-services';

const CLIENT_ID = '000000000000-relaye2e.apps.googleusercontent.com';
const CONFIG: MobileGoogleConfig = {
  clientId: CLIENT_ID,
  redirectUri: googleIosRedirectUri(CLIENT_ID),
  authEndpoint: 'http://127.0.0.1:9/auth',
  tokenEndpoint: 'http://127.0.0.1:9/token',
  ephemeralSession: true,
};
const CANCELLED = {
  ok: false,
  error: { code: 'provider_error', message: GOOGLE_SIGN_IN_CANCELLED },
};

describe('Google sign-in flights', () => {
  let harness: CoreHostHarness | null = null;

  afterEach(async () => {
    await harness?.close();
    harness = null;
  });

  const start = (authBrowser: HeldAuthBrowser) => {
    const tokenEndpoint = new RecordingTokenEndpoint();
    harness = startCoreHostHarness({
      platform: createTestPlatform(undefined, { authBrowser, tokenEndpoint }),
      google: CONFIG,
    });
    return { bridge: harness.connection.bridge, tokenEndpoint };
  };

  it('dismisses the active sheet and retries at once', async () => {
    const browser = new HeldAuthBrowser(false);
    const { bridge, tokenEndpoint } = start(browser);
    const first = bridge.invoke('oauth.google.authorize', { mode: 'local' });
    await vi.waitFor(() => {
      expect(browser.browses).toHaveLength(1);
    });

    const cancel = await bridge.invoke('oauth.google.cancel');
    const second = bridge.invoke('oauth.google.authorize', { mode: 'local' });

    expect(cancel).toEqual({ ok: true, data: { ok: true } });
    expect(await first).toEqual(CANCELLED);
    await vi.waitFor(() => {
      expect(browser.browses).toHaveLength(2);
    });
    const [firstFlight, secondFlight] = browser.browses.map(({ flightId }) => flightId);
    expect(browser.events).toEqual([
      `browse ${firstFlight ?? ''}`,
      `dismiss ${firstFlight ?? ''}`,
      `browse ${secondFlight ?? ''}`,
    ]);
    expect(secondFlight).not.toBe(firstFlight);
    browser.settle(secondFlight ?? '', { type: 'cancel' });
    expect(await second).toEqual(CANCELLED);
    expect(tokenEndpoint.grants).toEqual([]);
  });

  it('releases a timed out call', async () => {
    const time = new ManualTime();
    const browser = new HeldAuthBrowser(false);
    const loop = startPlatformLoop(
      createTestPlatform(undefined, {
        authBrowser: browser,
        tokenEndpoint: new RecordingTokenEndpoint(),
      }),
      time,
    );
    const authorizer = new MobileGoogleAuthorizer(CONFIG, loop.calls, 50);
    const cancelled = expect(authorizer.authorize()).rejects.toThrow(GOOGLE_SIGN_IN_CANCELLED);
    await vi.waitFor(() => {
      expect(browser.browses).toHaveLength(1);
    });

    await time.advance(50);

    await cancelled;
    const flightId = browser.browses[0]?.flightId ?? '';
    await vi.waitFor(() => {
      expect(browser.dismissed).toEqual([flightId]);
      expect(loop.results).toEqual([2]);
    });
    expect(time.pendingCount).toBe(0);
    browser.settle(flightId, { type: 'success', url: `${CONFIG.redirectUri}?code=x&state=y` });
    await vi.waitFor(() => {
      expect(loop.results).toEqual([2, 1]);
    });
    expect(loop.posted.map(({ type }) => type)).toEqual(['oauth.browse', 'oauth.dismiss']);
    expect(time.pendingCount).toBe(0);
  });

  it('ignores a late result of an older flight', async () => {
    const browser = new HeldAuthBrowser(false);
    const { bridge, tokenEndpoint } = start(browser);
    const first = bridge.invoke('oauth.google.authorize', { mode: 'local' });
    await vi.waitFor(() => {
      expect(browser.browses).toHaveLength(1);
    });
    const second = bridge.invoke('oauth.google.authorize', { mode: 'local' });
    await vi.waitFor(() => {
      expect(browser.browses).toHaveLength(2);
    });
    const [firstFlight, secondFlight] = browser.browses.map(({ flightId }) => flightId);
    const firstState = new URL(browser.browses[0]?.url ?? '').searchParams.get('state') ?? '';

    browser.settle(firstFlight ?? '', {
      type: 'success',
      url: `${CONFIG.redirectUri}?code=stary-kod&state=${firstState}`,
    });
    browser.settle(secondFlight ?? '', { type: 'cancel' });

    expect(await first).toEqual(CANCELLED);
    expect(await second).toEqual(CANCELLED);
    expect(browser.events).toEqual([
      `browse ${firstFlight ?? ''}`,
      `dismiss ${firstFlight ?? ''}`,
      `browse ${secondFlight ?? ''}`,
    ]);
    expect(tokenEndpoint.grants).toEqual([]);
    expect(await bridge.invoke('local.accounts.list')).toEqual({ ok: true, data: [] });
  });
});
