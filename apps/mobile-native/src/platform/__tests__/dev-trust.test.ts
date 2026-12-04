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
      expect(devTrust(extra, () => undefined).pinFor('127.0.0.1', 3993)).toBeUndefined();
    });
  });

  it('warns when the configured pins are not a certificate', () => {
    const warnings: string[] = [];

    const trust = devTrust(
      { e2eTrust: { pins: [{ port: 3993, certificatePem: 'nope' }] } },
      (line) => warnings.push(line),
    );

    expect(trust.pinFor('127.0.0.1', 3993)).toBeUndefined();
    expect(warnings).toEqual([expect.stringContaining('Ignoring the e2e trust pins')]);
  });

  it('refuses pins with a port that is not a positive integer and warns', () => {
    const warnings: string[] = [];
    const ports = [0, -1, 3993.5, 65_536];

    ports.forEach((port) => {
      const trust = devTrust(
        { e2eTrust: { pins: [{ port, certificatePem: GREENMAIL_CERT_PEM }] } },
        (line) => warnings.push(line),
      );
      expect(trust.pinFor('127.0.0.1', port)).toBeUndefined();
    });
    expect(warnings).toHaveLength(ports.length);
    warnings.forEach((line) => {
      expect(line).toContain('Ignoring the e2e trust configuration');
    });
  });

  it('warns when the e2e trust has the wrong shape', () => {
    const warnings: string[] = [];

    devTrust({ e2eTrust: 'pins' }, (line) => warnings.push(line));

    expect(warnings).toEqual([expect.stringContaining('Ignoring the e2e trust configuration')]);
  });

  it('stays silent without an e2e trust configuration', () => {
    const warnings: string[] = [];
    const configurations: unknown[] = [undefined, {}, { coreRuntime: 'worker' }];

    configurations.forEach((extra) => devTrust(extra, (line) => warnings.push(line)));

    expect(warnings).toEqual([]);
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
