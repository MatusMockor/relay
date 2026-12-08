import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  GOOGLE_TEST_CLIENT_ID,
  gmailTestRoutes,
  googleTestConfig,
  resolveTestInfra,
} from '../test-infra/index';

describe('resolveTestInfra', () => {
  it('defaults to the ports from docker-compose.test.yml', () => {
    const infra = resolveTestInfra({});
    expect(infra.postgres.url).toBe('postgres://relay:relay@127.0.0.1:5433/relay_test');
    expect(infra.greenmail).toMatchObject({
      host: '127.0.0.1',
      imapPort: 3143,
      smtpPort: 3025,
      apiUrl: 'http://127.0.0.1:8086',
      user: { email: 'relay@relay.test', login: 'relay@relay.test', password: 'relay-secret' },
    });
  });

  it('reads overrides from the environment and ignores invalid ports', () => {
    const infra = resolveTestInfra({
      GREENMAIL_HOST: 'greenmail',
      GREENMAIL_IMAP_PORT: '1143',
      GREENMAIL_SMTP_PORT: 'x',
    });
    expect(infra.greenmail.host).toBe('greenmail');
    expect(infra.greenmail.imapPort).toBe(1143);
    expect(infra.greenmail.smtpPort).toBe(3025);
  });
});

describe('docker-compose.test.yml', () => {
  it('keeps GreenMail authentication on', () => {
    const compose = readFileSync(
      new URL('../../../docker-compose.test.yml', import.meta.url),
      'utf8',
    );

    expect(compose).not.toContain('greenmail.auth.disabled');
  });
});

describe('Google test fixtures', () => {
  it('builds the test client config from the stub endpoints', () => {
    expect(
      googleTestConfig({
        authUrl: 'http://127.0.0.1:1/auth',
        tokenUrl: 'http://127.0.0.1:1/token',
      }),
    ).toEqual({
      clientId: GOOGLE_TEST_CLIENT_ID,
      redirectUri: 'com.googleusercontent.apps.000000000000-relaye2e:/oauth2redirect',
      authEndpoint: 'http://127.0.0.1:1/auth',
      tokenEndpoint: 'http://127.0.0.1:1/token',
      ephemeralSession: true,
    });
  });

  it('routes the Gmail hosts to the GreenMail TLS ports', () => {
    const { greenmail } = resolveTestInfra({ GREENMAIL_IMAPS_PORT: '4993' });

    expect(gmailTestRoutes(greenmail)).toEqual([
      { from: { host: 'imap.gmail.com', port: 993 }, to: { host: '127.0.0.1', port: 4993 } },
      { from: { host: 'smtp.gmail.com', port: 465 }, to: { host: '127.0.0.1', port: 3465 } },
    ]);
  });
});
