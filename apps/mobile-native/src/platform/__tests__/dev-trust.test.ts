import { GREENMAIL_CERT_PEM } from '@relay/react-native-node/testing';
import { devTrust } from '../dev-trust';

describe('devTrust', () => {
  it('production configuration has no test trust', () => {
    const configurations: unknown[] = [
      undefined,
      {},
      { coreRuntime: 'worker' },
      { e2eTrust: { pins: [{ port: 3993, certificatePem: 'nope' }] } },
    ];

    configurations.forEach((extra) => {
      expect(devTrust(extra).pinFor('127.0.0.1', 3993)).toBeUndefined();
    });
  });

  it('e2e trust pins loopback only', () => {
    const trust = devTrust({
      e2eTrust: { pins: [{ port: 3993, certificatePem: GREENMAIL_CERT_PEM }] },
    });

    expect(trust.pinFor('localhost', 3993)).toContain('BEGIN CERTIFICATE');
    expect(trust.pinFor('127.0.0.1', 3993)).toContain('BEGIN CERTIFICATE');
    expect(trust.pinFor('relay.test', 3993)).toBeUndefined();
    expect(trust.pinFor('localhost', 3465)).toBeUndefined();
  });
});
