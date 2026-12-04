import type { ImapSmtpSettings } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { classifyConnectionError, classifyConnectionTest } from '../../src/accounts';

const failedImap = (error: string | null) => ({
  imap: { ok: false, error },
  smtp: { ok: true, error: null },
});

const kindOf = (error: string) => classifyConnectionTest(failedImap(error))[0]?.kind;

const settings: ImapSmtpSettings = {
  imap: { host: 'localhost', port: 3993, secure: true },
  smtp: { host: 'smtp.firma.sk', port: 3465, secure: true },
  username: 'jana@firma.sk',
};

describe('connection problems', () => {
  it.each([
    ['connect ECONNREFUSED 127.0.0.1:3993', 'unreachable'],
    ['getaddrinfo ENOTFOUND imap.neexistuje.sk', 'unreachable'],
    ['connect ETIMEDOUT 10.0.0.1:993', 'unreachable'],
    ['Connection timeout', 'unreachable'],
    ['IMAP connect failed: connect ECONNREFUSED 127.0.0.1:3993', 'unreachable'],
    ['IMAP authentication failed', 'login'],
    ['connect ECONNREFUSED 1.2.3.4:535', 'unreachable'],
    ['535-5.7.8 Username and Password not accepted', 'login'],
    ['Invalid credentials (Failure)', 'login'],
    ['Command failed: [AUTHENTICATIONFAILED] Authentication failed.', 'login'],
    ['Invalid login: 535 Authentication failed', 'login'],
    ['self-signed certificate', 'certificate'],
    ['unable to verify the first certificate', 'certificate'],
    ['CERT_HAS_EXPIRED', 'certificate'],
    [
      "Hostname/IP does not match certificate's altnames: Host: localhost. is not in the cert's altnames: DNS:greenmail",
      'certificate',
    ],
    ['Something odd happened', 'other'],
  ])('classifies connection failures: %s', (error, kind) => {
    expect(kindOf(error)).toBe(kind);
  });

  it('returns no problems when both checks pass', () => {
    expect(
      classifyConnectionTest({ imap: { ok: true, error: null }, smtp: { ok: true, error: null } }),
    ).toEqual([]);
  });

  it('writes Slovak messages and names the unreachable host', () => {
    expect(classifyConnectionTest(failedImap('getaddrinfo ENOTFOUND imap.neexistuje.sk'))).toEqual([
      {
        kind: 'unreachable',
        protocol: 'imap',
        message: 'Server imap.neexistuje.sk je nedostupný. Skontroluj adresu a port.',
      },
    ]);
    expect(classifyConnectionTest(failedImap('Invalid credentials'))[0]?.message).toBe(
      'Prihlásenie zlyhalo. Skontroluj e-mail a heslo.',
    );
    expect(classifyConnectionTest(failedImap('self-signed certificate'))[0]?.message).toBe(
      'Certifikát servera nie je dôveryhodný.',
    );
    expect(classifyConnectionTest(failedImap(null))[0]).toEqual({
      kind: 'other',
      protocol: 'imap',
      message: 'Pripojenie k serveru zlyhalo.',
    });
  });

  it('prefers the host from the entered settings', () => {
    expect(
      classifyConnectionTest(failedImap('connect ECONNREFUSED 127.0.0.1:3993'), settings)[0]
        ?.message,
    ).toBe('Server localhost je nedostupný. Skontroluj adresu a port.');
  });

  it('prefixes the protocol when both checks fail', () => {
    expect(
      classifyConnectionTest(
        {
          imap: { ok: false, error: 'connect ECONNREFUSED 127.0.0.1:3993' },
          smtp: { ok: false, error: 'Invalid login: 535 Authentication failed' },
        },
        settings,
      ),
    ).toEqual([
      {
        kind: 'unreachable',
        protocol: 'imap',
        message: 'IMAP: Server localhost je nedostupný. Skontroluj adresu a port.',
      },
      {
        kind: 'login',
        protocol: 'smtp',
        message: 'SMTP: Prihlásenie zlyhalo. Skontroluj e-mail a heslo.',
      },
    ]);
  });

  it('splits the combined provider error into two problems', () => {
    const error = new Error(
      'Could not connect to jana@firma.sk: IMAP: Invalid credentials (Failure); SMTP: self-signed certificate',
    );
    expect(classifyConnectionError(error)).toEqual([
      {
        kind: 'login',
        protocol: 'imap',
        message: 'IMAP: Prihlásenie zlyhalo. Skontroluj e-mail a heslo.',
      },
      {
        kind: 'certificate',
        protocol: 'smtp',
        message: 'SMTP: Certifikát servera nie je dôveryhodný.',
      },
    ]);
  });

  it('reads a single failed protocol from the provider error', () => {
    expect(
      classifyConnectionError(
        new Error('Could not connect to jana@firma.sk: SMTP: getaddrinfo ENOTFOUND smtp.firma.sk'),
      ),
    ).toEqual([
      {
        kind: 'unreachable',
        protocol: 'smtp',
        message: 'Server smtp.firma.sk je nedostupný. Skontroluj adresu a port.',
      },
    ]);
  });

  it('ignores errors that are not connection failures', () => {
    expect(classifyConnectionError(new Error('Account jana@firma.sk already exists'))).toEqual([]);
    expect(classifyConnectionError('nope')).toEqual([]);
  });
});
