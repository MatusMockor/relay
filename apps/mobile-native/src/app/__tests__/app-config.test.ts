import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import appConfig from '../../../app.config';
import { e2eCoreOptionsOf } from '../../core/e2e-core-options';

const FIXTURES = join(__dirname, '../../../../../packages/react-native-node/test/fixtures');
const GREENMAIL_CERT_PEM = readFileSync(join(FIXTURES, 'greenmail-cert.pem'), 'utf8');
const STARTTLS_CERT_PEM = readFileSync(join(FIXTURES, 'starttls-cert.pem'), 'utf8');

const env: Record<string, string | undefined> = process.env;

const setEnv = (name: string, value: string | undefined): void => {
  if (value === undefined) {
    Reflect.deleteProperty(env, name);
    return;
  }
  env[name] = value;
};

const configWith = (name: string, value: string | undefined) => {
  const previous = env[name];
  setEnv(name, value);
  try {
    return appConfig();
  } finally {
    setEnv(name, previous);
  }
};

describe('app config', () => {
  it.each([undefined, 'garbage'])(
    'production configuration has no test trust (variant %s)',
    (variant) => {
      const config = configWith('RELAY_APP_VARIANT', variant);

      expect(config.name).toBe('Relay');
      expect(config.ios?.bundleIdentifier).toBe('sk.relay.mobile');
      expect(config.extra?.e2eTrust).toBeUndefined();
      expect(config.extra?.e2eHoldHistory).toBeUndefined();
      expect(config.extra?.e2eQuietLogs).toBeUndefined();
      expect(config.ios?.infoPlist).toBeUndefined();
      expect(e2eCoreOptionsOf(config.extra)).toEqual({});
      expect(JSON.stringify(config)).not.toContain('BEGIN CERTIFICATE');
    },
  );

  it('pins only the GreenMail and STARTTLS test ports, IMAP STARTTLS on 3144 included', () => {
    const config = configWith('RELAY_APP_VARIANT', 'e2e');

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
    const config = configWith('RELAY_APP_VARIANT', 'e2e');

    expect(config.extra?.e2eHoldHistory).toBe(true);
    expect(config.extra?.e2eQuietLogs).toBe(true);
    expect(e2eCoreOptionsOf(config.extra)).toEqual({
      historyCadence: { startDelayMs: 3_600_000 },
    });
  });

  it('keeps the dev menu closed at launch and hides its floating button in the e2e build', () => {
    const config = configWith('RELAY_APP_VARIANT', 'e2e');

    expect(config.ios?.infoPlist).toEqual({
      EXDevMenuShowsAtLaunch: false,
      EXDevMenuIsOnboardingFinished: true,
      EXDevMenuShowFloatingActionButton: false,
    });
  });

  it.each([
    [undefined, 'worker'],
    ['in-process', 'in-process'],
    ['unknown', 'worker'],
  ])('reads the core runtime %s as %s', (value, expected) => {
    const config = configWith('EXPO_PUBLIC_RELAY_CORE_RUNTIME', value);

    expect(config.extra?.coreRuntime).toBe(expected);
  });
});
