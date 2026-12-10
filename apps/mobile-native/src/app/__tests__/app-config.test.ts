import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import appConfig from '../../../app.config';
import {
  E2E_BUNDLE_IDENTIFIER,
  PRODUCTION_BUNDLE_IDENTIFIER,
  refreshTaskIdentifier,
} from '../../../app-variant';
import { mobileCoreOptions } from '../../core/core-options';

const FIXTURES = join(__dirname, '../../../../../packages/react-native-node/test/fixtures');
const GREENMAIL_CERT_PEM = readFileSync(join(FIXTURES, 'greenmail-cert.pem'), 'utf8');
const STARTTLS_CERT_PEM = readFileSync(join(FIXTURES, 'starttls-cert.pem'), 'utf8');

const CLIENT_ID = '123456789012-abcdef.apps.googleusercontent.com';
const E2E_CLIENT_ID = '000000000000-relaye2e.apps.googleusercontent.com';
const CLIENT_ID_VARIABLE = 'RELAY_GOOGLE_IOS_CLIENT_ID';

const PRODUCTION_INFO_PLIST = {
  ITSAppUsesNonExemptEncryption: false,
  UIBackgroundModes: ['fetch'],
  BGTaskSchedulerPermittedIdentifiers: ['sk.relay.mobile.refresh'],
};

const env: Record<string, string | undefined> = process.env;

const setEnv = (name: string, value: string | undefined): void => {
  if (value === undefined) {
    Reflect.deleteProperty(env, name);
    return;
  }
  env[name] = value;
};

const configWith = (values: Record<string, string | undefined>) => {
  const applied = Object.entries({
    [CLIENT_ID_VARIABLE]: undefined,
    EAS_BUILD: undefined,
    ...values,
  });
  const previous = applied.map(([name]) => [name, env[name]] as const);
  applied.forEach(([name, value]) => {
    setEnv(name, value);
  });
  try {
    return appConfig();
  } finally {
    previous.forEach(([name, value]) => {
      setEnv(name, value);
    });
  }
};

describe('app config', () => {
  it.each([undefined, 'garbage'])(
    'production configuration has no test trust (variant %s)',
    (variant) => {
      const config = configWith({ RELAY_APP_VARIANT: variant });

      expect(config.name).toBe('Relay');
      expect(config.ios?.bundleIdentifier).toBe('sk.relay.mobile');
      expect(config.extra?.e2eTrust).toBeUndefined();
      expect(config.extra?.e2eHoldHistory).toBeUndefined();
      expect(config.extra?.e2eQuietLogs).toBeUndefined();
      expect(config.extra?.googleOAuth).toBeUndefined();
      expect(config.ios?.infoPlist).toEqual(PRODUCTION_INFO_PLIST);
      expect(mobileCoreOptions(config.extra, PRODUCTION_BUNDLE_IDENTIFIER)).toEqual({});
      expect(JSON.stringify(config)).not.toContain('BEGIN CERTIFICATE');
    },
  );

  it('pins only the GreenMail and STARTTLS test ports, IMAP STARTTLS on 3144 included', () => {
    const config = configWith({ RELAY_APP_VARIANT: 'e2e' });

    expect(config.name).toBe('Relay E2E');
    expect(config.ios?.bundleIdentifier).toBe('sk.relay.mobile.e2e');
    expect(config.extra?.e2eTrust).toEqual({
      pins: [
        { port: 3993, certificatePem: GREENMAIL_CERT_PEM },
        { port: 3465, certificatePem: GREENMAIL_CERT_PEM },
        { port: 3587, certificatePem: STARTTLS_CERT_PEM },
        { port: 3144, certificatePem: STARTTLS_CERT_PEM },
      ],
    });
  });

  it('holds the history backfill in the e2e build', () => {
    const config = configWith({ RELAY_APP_VARIANT: 'e2e' });

    expect(config.extra?.e2eHoldHistory).toBe(true);
    expect(config.extra?.e2eQuietLogs).toBe(true);
    expect(mobileCoreOptions(config.extra, E2E_BUNDLE_IDENTIFIER).historyCadence).toEqual({
      startDelayMs: 3_600_000,
    });
  });

  it('keeps the dev menu closed at launch and hides its floating button in the e2e build', () => {
    const config = configWith({ RELAY_APP_VARIANT: 'e2e' });

    expect(config.ios?.infoPlist).toMatchObject({
      EXDevMenuShowsAtLaunch: false,
      EXDevMenuIsOnboardingFinished: true,
      EXDevMenuShowFloatingActionButton: false,
    });
  });

  it('reads the Google iOS client ID from the environment', () => {
    const config = configWith({ [CLIENT_ID_VARIABLE]: CLIENT_ID });

    expect(config.extra?.googleOAuth).toEqual({ iosClientId: CLIENT_ID });
    expect(mobileCoreOptions(config.extra, PRODUCTION_BUNDLE_IDENTIFIER)).toEqual({
      google: {
        clientId: CLIENT_ID,
        redirectUri: 'com.googleusercontent.apps.123456789012-abcdef:/oauth2redirect',
        ephemeralSession: false,
      },
    });
  });

  it.each(['', 'garbage', '123456789012-abcdef', 'x-abcdef.apps.googleusercontent.com'])(
    'refuses a malformed client ID (%j)',
    (value) => {
      expect(() => configWith({ [CLIENT_ID_VARIABLE]: value })).toThrow(
        'RELAY_GOOGLE_IOS_CLIENT_ID is not an iOS OAuth client ID (<number>-<hash>.apps.googleusercontent.com)',
      );
    },
  );

  it('refuses an EAS build without the Google client ID', () => {
    expect(() => configWith({ EAS_BUILD: 'true' })).toThrow(
      'RELAY_GOOGLE_IOS_CLIENT_ID must be set for an EAS build',
    );
    expect(
      configWith({ EAS_BUILD: 'true', [CLIENT_ID_VARIABLE]: CLIENT_ID }).extra?.googleOAuth,
    ).toEqual({
      iosClientId: CLIENT_ID,
    });
  });

  it('keeps test endpoints, routes and local networking out of production', () => {
    const config = configWith({ [CLIENT_ID_VARIABLE]: CLIENT_ID });

    expect(config.extra?.e2eGoogle).toBeUndefined();
    expect(config.extra?.e2eRoutes).toBeUndefined();
    expect(config.ios?.infoPlist).toEqual(PRODUCTION_INFO_PLIST);
    expect(JSON.stringify(config)).not.toContain('127.0.0.1');
    expect(JSON.stringify(config)).not.toContain(E2E_CLIENT_ID);
  });

  it('points the e2e build at the test Google endpoints and routes Gmail to GreenMail', () => {
    const config = configWith({ RELAY_APP_VARIANT: 'e2e', [CLIENT_ID_VARIABLE]: CLIENT_ID });

    expect(config.extra?.googleOAuth).toEqual({ iosClientId: E2E_CLIENT_ID });
    expect(config.extra?.e2eGoogle).toEqual({
      authEndpoint: 'http://127.0.0.1:8096/auth',
      tokenEndpoint: 'http://127.0.0.1:8096/token',
    });
    expect(config.extra?.e2eRoutes).toEqual([
      { from: { host: 'imap.gmail.com', port: 993 }, to: { host: '127.0.0.1', port: 3993 } },
      { from: { host: 'smtp.gmail.com', port: 465 }, to: { host: '127.0.0.1', port: 3465 } },
    ]);
    expect(config.ios?.infoPlist?.NSAppTransportSecurity).toEqual({
      NSAllowsLocalNetworking: true,
    });
  });

  it('registers the refresh identifier and the fetch mode for both variants', () => {
    const production = configWith({ [CLIENT_ID_VARIABLE]: CLIENT_ID });
    const e2e = configWith({ RELAY_APP_VARIANT: 'e2e' });

    expect(refreshTaskIdentifier(PRODUCTION_BUNDLE_IDENTIFIER)).toBe('sk.relay.mobile.refresh');
    [production, e2e].forEach((config) => {
      expect(config.ios?.infoPlist?.UIBackgroundModes).toEqual(['fetch']);
      expect(config.ios?.infoPlist?.BGTaskSchedulerPermittedIdentifiers).toEqual([
        refreshTaskIdentifier(config.ios?.bundleIdentifier ?? ''),
      ]);
    });
    expect(e2e.ios?.infoPlist?.BGTaskSchedulerPermittedIdentifiers).toEqual([
      'sk.relay.mobile.e2e.refresh',
    ]);
    expect(e2e.ios?.infoPlist).toMatchObject({
      EXDevMenuShowsAtLaunch: false,
      EXDevMenuIsOnboardingFinished: true,
      EXDevMenuShowFloatingActionButton: false,
      NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
    });
  });

  it('carries the EAS project and the App Store declarations for both variants', () => {
    const production = configWith({});
    const e2e = configWith({ RELAY_APP_VARIANT: 'e2e' });

    [production, e2e].forEach((config) => {
      expect(config.owner).toBe('codevoapps-team');
      expect(config.version).toBe('1.0.0');
      expect(config.extra?.eas).toEqual({ projectId: '36005aa3-b73e-4c5d-968b-01b331c60607' });
      expect(config.ios?.buildNumber).toBeUndefined();
      expect(config.ios?.infoPlist?.ITSAppUsesNonExemptEncryption).toBe(false);
      expect(config.ios?.privacyManifests).toMatchObject({
        NSPrivacyTracking: false,
        NSPrivacyTrackingDomains: [],
        NSPrivacyCollectedDataTypes: [],
      });
      expect(
        config.ios?.privacyManifests?.NSPrivacyAccessedAPITypes?.map(
          ({ NSPrivacyAccessedAPIType, NSPrivacyAccessedAPITypeReasons }) =>
            `${NSPrivacyAccessedAPIType}:${NSPrivacyAccessedAPITypeReasons.join(',')}`,
        ),
      ).toEqual([
        'NSPrivacyAccessedAPICategoryUserDefaults:CA92.1',
        'NSPrivacyAccessedAPICategoryFileTimestamp:C617.1',
        'NSPrivacyAccessedAPICategorySystemBootTime:35F9.1',
        'NSPrivacyAccessedAPICategoryDiskSpace:E174.1',
      ]);
    });
  });

  it.each([
    [undefined, 'worker'],
    ['in-process', 'in-process'],
    ['unknown', 'worker'],
  ])('reads the core runtime %s as %s', (value, expected) => {
    const config = configWith({ EXPO_PUBLIC_RELAY_CORE_RUNTIME: value });

    expect(config.extra?.coreRuntime).toBe(expected);
  });
});
