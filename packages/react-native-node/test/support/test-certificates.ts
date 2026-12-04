import { readFileSync } from 'node:fs';
import { testInfra } from '@relay/config/test-infra';
import type { DevTrustPin } from '../../src/sockets/dev-trust';

const fixture = (name: string): string =>
  readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');

export const GREENMAIL_CERT_PEM = fixture('greenmail-cert.pem');
export const STARTTLS_CERT_PEM = fixture('starttls-cert.pem');
export const STARTTLS_KEY_PEM = fixture('starttls-key.pem');

export const TEST_TRUST_PINS: readonly DevTrustPin[] = [
  { port: testInfra.greenmail.imapsPort, certificatePem: GREENMAIL_CERT_PEM },
  { port: testInfra.greenmail.smtpsPort, certificatePem: GREENMAIL_CERT_PEM },
  { port: 3587, certificatePem: STARTTLS_CERT_PEM },
];
