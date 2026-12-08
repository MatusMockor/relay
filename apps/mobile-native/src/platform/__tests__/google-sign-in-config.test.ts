import { E2E_BUNDLE_IDENTIFIER, PRODUCTION_BUNDLE_IDENTIFIER } from '../../../app-variant';
import { googleSignInConfig } from '../google-sign-in-config';

const CLIENT_ID = '123456789012-abcdef.apps.googleusercontent.com';
const REDIRECT = 'com.googleusercontent.apps.123456789012-abcdef:/oauth2redirect';
const GOOGLE_OAUTH = { googleOAuth: { iosClientId: CLIENT_ID } };
const E2E_GOOGLE = {
  e2eGoogle: {
    authEndpoint: 'http://127.0.0.1:8096/auth',
    tokenEndpoint: 'http://127.0.0.1:8096/token',
  },
};
const GMAIL_ROUTES = {
  e2eRoutes: [
    { from: { host: 'imap.gmail.com', port: 993 }, to: { host: '127.0.0.1', port: 3993 } },
    { from: { host: 'smtp.gmail.com', port: 465 }, to: { host: '127.0.0.1', port: 3465 } },
  ],
};
const E2E_EXTRA = { ...GOOGLE_OAUTH, ...E2E_GOOGLE, ...GMAIL_ROUTES };
const PRODUCTION_CONFIG = { clientId: CLIENT_ID, redirectUri: REDIRECT, ephemeralSession: false };
const NO_ENDPOINTS = 'Google sign-in is off: the e2e build has no valid test endpoints';
const NO_ROUTES = 'Google sign-in is off: the e2e build does not route the Gmail servers';

const recordingWarn = () => {
  const warnings: string[] = [];
  return { warnings, warn: (line: string) => warnings.push(line) };
};

describe('googleSignInConfig', () => {
  it('derives the redirect from the client ID', () => {
    const config = googleSignInConfig(GOOGLE_OAUTH, PRODUCTION_BUNDLE_IDENTIFIER);

    expect(config?.clientId).toBe(CLIENT_ID);
    expect(config?.redirectUri).toBe(REDIRECT);
  });

  it("uses Google's endpoints and the shared session in production", () => {
    const { warnings, warn } = recordingWarn();

    const config = googleSignInConfig(GOOGLE_OAUTH, PRODUCTION_BUNDLE_IDENTIFIER, warn);
    const withTestEndpoints = googleSignInConfig(
      { ...GOOGLE_OAUTH, ...E2E_GOOGLE },
      PRODUCTION_BUNDLE_IDENTIFIER,
      warn,
    );
    const unknownBuild = googleSignInConfig({ ...GOOGLE_OAUTH, ...E2E_GOOGLE }, undefined, warn);

    expect(config).toEqual(PRODUCTION_CONFIG);
    expect(withTestEndpoints).toEqual(PRODUCTION_CONFIG);
    expect(unknownBuild).toEqual(PRODUCTION_CONFIG);
    expect(warnings).toEqual([
      'Ignoring the e2e Google configuration: sk.relay.mobile is not the e2e build',
      'Ignoring the e2e Google configuration: undefined is not the e2e build',
    ]);
  });

  it('honours test endpoints only in the e2e build', () => {
    const { warnings, warn } = recordingWarn();

    const config = googleSignInConfig(E2E_EXTRA, E2E_BUNDLE_IDENTIFIER, warn);

    expect(config).toEqual({
      clientId: CLIENT_ID,
      redirectUri: REDIRECT,
      authEndpoint: 'http://127.0.0.1:8096/auth',
      tokenEndpoint: 'http://127.0.0.1:8096/token',
      ephemeralSession: true,
    });
    expect(warnings).toEqual([]);
  });

  it.each([
    ['https://accounts.google.com/o/oauth2/v2/auth', 'http://127.0.0.1:8096/token'],
    ['http://192.168.1.5:8096/auth', 'http://127.0.0.1:8096/token'],
    ['http://127.0.0.1:8096/auth', 'http://relay.test:8096/token'],
    ['http://127.0.0.1:8096/auth', 'ftp://127.0.0.1:8096/token'],
    ['http://127.0.0.1:8096/auth', 42],
  ])(
    'turns sign-in off for test endpoints that are not loopback (%s, %s)',
    (authEndpoint, tokenEndpoint) => {
      const { warnings, warn } = recordingWarn();

      const config = googleSignInConfig(
        { ...E2E_EXTRA, e2eGoogle: { authEndpoint, tokenEndpoint } },
        E2E_BUNDLE_IDENTIFIER,
        warn,
      );

      expect(config).toBeUndefined();
      expect(warnings).toEqual([
        expect.stringContaining('Ignoring the e2e Google configuration'),
        NO_ENDPOINTS,
      ]);
    },
  );

  it('turns sign-in off in the e2e build without test endpoints', () => {
    const { warnings, warn } = recordingWarn();

    const config = googleSignInConfig(
      { ...GOOGLE_OAUTH, ...GMAIL_ROUTES },
      E2E_BUNDLE_IDENTIFIER,
      warn,
    );

    expect(config).toBeUndefined();
    expect(warnings).toEqual([NO_ENDPOINTS]);
  });

  it.each([
    [{}, []],
    [{ e2eRoutes: GMAIL_ROUTES.e2eRoutes.slice(0, 1) }, []],
    [{ e2eRoutes: GMAIL_ROUTES.e2eRoutes.slice(1) }, []],
    [
      {
        e2eRoutes: [
          { from: { host: 'imap.gmail.com', port: 993 }, to: { host: 'relay.test', port: 3993 } },
        ],
      },
      [expect.stringContaining('Ignoring the e2e routes')],
    ],
  ])(
    'turns sign-in off in the e2e build without both Gmail routes (%#)',
    (routes, routeWarnings) => {
      const { warnings, warn } = recordingWarn();

      const config = googleSignInConfig(
        { ...GOOGLE_OAUTH, ...E2E_GOOGLE, ...routes },
        E2E_BUNDLE_IDENTIFIER,
        warn,
      );

      expect(config).toBeUndefined();
      expect(warnings).toEqual([...routeWarnings, NO_ROUTES]);
    },
  );

  it('has no config without a client ID', () => {
    const extras: unknown[] = [
      undefined,
      {},
      E2E_GOOGLE,
      { googleOAuth: {} },
      { googleOAuth: { iosClientId: 'garbage' } },
      { googleOAuth: { iosClientId: 'garbage.apps.googleusercontent.com' } },
    ];

    extras.forEach((extra) => {
      expect(googleSignInConfig(extra, E2E_BUNDLE_IDENTIFIER, () => undefined)).toBeUndefined();
    });
  });
});
