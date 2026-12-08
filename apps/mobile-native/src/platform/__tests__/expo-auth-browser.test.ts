import { googleIosRedirectUri, type MobileGoogleConfig } from '@relay/shared/domain';
import { authSessionNative } from '../../../test/support/auth-session-native';
import { ExpoAuthBrowser } from '../expo-auth-browser';

const CLIENT_ID = '123456789012-abcdef.apps.googleusercontent.com';
const REDIRECT = googleIosRedirectUri(CLIENT_ID);
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=x&state=s';
const CALLBACK = `${REDIRECT}?state=s&code=c`;

const PRODUCTION: MobileGoogleConfig = {
  clientId: CLIENT_ID,
  redirectUri: REDIRECT,
  ephemeralSession: false,
};

const E2E: MobileGoogleConfig = {
  ...PRODUCTION,
  authEndpoint: 'http://127.0.0.1:8096/auth',
  tokenEndpoint: 'http://127.0.0.1:8096/token',
  ephemeralSession: true,
};

const flushed = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('ExpoAuthBrowser', () => {
  it('opens the auth session with the redirect and the session kind', async () => {
    const browser = new ExpoAuthBrowser(E2E);

    const result = browser.browse('f1', 'http://127.0.0.1:8096/auth?state=s', REDIRECT, true);
    await flushed();
    authSessionNative.settle({ type: 'success', url: CALLBACK });

    expect(await result).toEqual({ type: 'success', url: CALLBACK });
    expect(authSessionNative.openings).toHaveLength(1);
    expect(authSessionNative.openings[0]).toMatchObject({
      url: 'http://127.0.0.1:8096/auth?state=s',
      redirectUrl: REDIRECT,
      options: { preferEphemeralSession: true },
    });
  });

  it('dismisses the active flight while it is open', async () => {
    const browser = new ExpoAuthBrowser(PRODUCTION);
    const result = browser.browse('f1', GOOGLE_AUTH_URL, REDIRECT, false);
    await flushed();

    await browser.dismiss('f1');

    expect(authSessionNative.dismissals).toBe(1);
    expect(await result).toEqual({ type: 'cancel' });
    expect(authSessionNative.openings).toHaveLength(1);
  });

  it('ignores a dismiss of another flight', async () => {
    const browser = new ExpoAuthBrowser(PRODUCTION);
    const result = browser.browse('f2', GOOGLE_AUTH_URL, REDIRECT, false);
    await flushed();

    await browser.dismiss('f1');
    authSessionNative.settle({ type: 'success', url: CALLBACK });

    expect(authSessionNative.dismissals).toBe(0);
    expect(await result).toEqual({ type: 'success', url: CALLBACK });
  });

  it('compares the origin and path of an endpoint that has a query', async () => {
    const browser = new ExpoAuthBrowser({
      ...E2E,
      authEndpoint: 'http://127.0.0.1:8096/auth?hl=sk',
    });

    const result = browser.browse('f1', 'http://127.0.0.1:8096/auth?hl=sk&state=s', REDIRECT, true);
    await flushed();
    authSessionNative.settle({ type: 'success', url: CALLBACK });

    expect(await result).toEqual({ type: 'success', url: CALLBACK });
  });

  it.each([
    [{ type: 'cancel' }],
    [{ type: 'dismiss' }],
    [{ type: 'locked' }],
    [{ type: 'success' }],
    [{ type: 'success', url: 42 }],
    [null],
  ])('answers cancel for a closed sheet (%j)', async (closed) => {
    const browser = new ExpoAuthBrowser(PRODUCTION);
    const result = browser.browse('f1', GOOGLE_AUTH_URL, REDIRECT, false);
    await flushed();

    authSessionNative.settle(closed);

    expect(await result).toEqual({ type: 'cancel' });
  });

  it.each([
    [PRODUCTION, 'https://accounts.google.com.evil.test/o/oauth2/v2/auth?state=s', REDIRECT],
    [PRODUCTION, 'https://accounts.google.com@evil.test/o/oauth2/v2/auth?state=s', REDIRECT],
    [PRODUCTION, 'https://accounts.google.com/o/oauth2/v2/other?state=s', REDIRECT],
    [PRODUCTION, 'https://accounts.google.com/o/oauth2/v2/authorize?state=s', REDIRECT],
    [PRODUCTION, 'http://accounts.google.com/o/oauth2/v2/auth?state=s', REDIRECT],
    [PRODUCTION, 'http://127.0.0.1:8096/auth?state=s', REDIRECT],
    [PRODUCTION, 'not a url', REDIRECT],
    [PRODUCTION, 'https://jana:heslo@accounts.google.com/o/oauth2/v2/auth?state=s', REDIRECT],
    [PRODUCTION, 'https://jana@accounts.google.com/o/oauth2/v2/auth?state=s', REDIRECT],
    [PRODUCTION, `${GOOGLE_AUTH_URL}#state=iny`, REDIRECT],
    [PRODUCTION, `${GOOGLE_AUTH_URL}#`, REDIRECT],
    [PRODUCTION, GOOGLE_AUTH_URL, 'com.googleusercontent.apps.1-other:/oauth2redirect'],
    [E2E, GOOGLE_AUTH_URL, REDIRECT],
    [E2E, 'http://127.0.0.1:8097/auth?state=s', REDIRECT],
  ])('refuses an unexpected URL without opening (%#)', async (config, url, redirect) => {
    const browser = new ExpoAuthBrowser(config);

    await expect(browser.browse('f1', url, redirect, false)).rejects.toMatchObject({
      code: 'validation_failed',
    });
    expect(authSessionNative.openings).toEqual([]);
  });
});
