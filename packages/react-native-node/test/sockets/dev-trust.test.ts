import { describe, expect, it } from 'vitest';
import { createDevTrust, isLoopbackHost, NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import {
  GREENMAIL_CERT_PEM,
  STARTTLS_KEY_PEM,
  TEST_TRUST_PINS,
} from '../support/test-certificates';

describe('dev trust', () => {
  it('pins only loopback hosts on the configured ports', () => {
    const trust = createDevTrust(TEST_TRUST_PINS);

    expect(trust.pinFor('localhost', 3993)).toBe(GREENMAIL_CERT_PEM);
    expect(trust.pinFor('::1', 3465)).toBe(GREENMAIL_CERT_PEM);
    expect(trust.pinFor('127.0.0.1', 993)).toBeUndefined();
    expect(trust.pinFor('relay.test', 3993)).toBeUndefined();
    expect(isLoopbackHost('relay.test')).toBe(false);
    expect(isLoopbackHost('127.0.0.1')).toBe(true);
    expect(NO_DEV_TRUST.pinFor('localhost', 3993)).toBeUndefined();
  });

  it('rejects a pin that is not a PEM certificate', () => {
    const twoCertificates = `${GREENMAIL_CERT_PEM}${GREENMAIL_CERT_PEM}`;

    expect(() => createDevTrust([{ port: 3993, certificatePem: 'not a certificate' }])).toThrow();
    expect(() => createDevTrust([{ port: 3993, certificatePem: STARTTLS_KEY_PEM }])).toThrow();
    expect(() => createDevTrust([{ port: 3993, certificatePem: twoCertificates }])).toThrow();
    expect(() => createDevTrust([{ port: 0, certificatePem: GREENMAIL_CERT_PEM }])).toThrow();
  });

  it('rejects a PEM block without a DER certificate body', () => {
    const block = (body: string): string =>
      `-----BEGIN CERTIFICATE-----\n${body}-----END CERTIFICATE-----\n`;

    expect(() => createDevTrust([{ port: 3993, certificatePem: block('\n') }])).toThrow();
    expect(() => createDevTrust([{ port: 3993, certificatePem: block('anVuaw==\n') }])).toThrow();
    expect(() => createDevTrust([{ port: 3993, certificatePem: block('AAAA\n') }])).toThrow();
  });
});
