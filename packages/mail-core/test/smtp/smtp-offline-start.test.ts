import type { GreenMailUser } from '@relay/config/test-infra';
import dns from 'node:dns';
import { createRequire } from 'node:module';
import os, { type NetworkInterfaceInfo } from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildAccount, passwordCredentials } from '../support/accounts';
import { createGreenMailUser, deleteGreenMailUser, greenmailSmtp } from '../support/greenmail';
import { buildOutgoing } from '../support/outgoing';

const loadModule = createRequire(import.meta.url);

const ipv6 = (address: string, internal: boolean): NetworkInterfaceInfo => ({
  address,
  netmask: 'ffff:ffff:ffff:ffff::',
  family: 'IPv6',
  mac: '00:00:00:00:00:00',
  internal,
  cidr: `${address}/64`,
  scopeid: 0,
});

const offlineInterfaces = (): NodeJS.Dict<NetworkInterfaceInfo[]> => ({
  lo0: [
    {
      address: '127.0.0.1',
      netmask: '255.0.0.0',
      family: 'IPv4',
      mac: '00:00:00:00:00:00',
      internal: true,
      cidr: '127.0.0.1/8',
    },
    ipv6('::1', true),
  ],
  utun0: [ipv6('fe80::1', false)],
});

const loadSenderWhileOffline = async () => {
  const interfaces = vi.spyOn(os, 'networkInterfaces').mockImplementation(offlineInterfaces);
  const { SmtpMailSender } = await import('../../src');
  const { createTokenProvider } = await import('../support/provider-harness');
  interfaces.mockRestore();
  return new SmtpMailSender({ tokens: createTokenProvider(), allowPlaintext: true });
};

type DnsCallback = (error: null, addresses: string[]) => void;

const answerWith =
  (address: string) =>
  (_hostname: string, ...rest: unknown[]): void => {
    (rest.at(-1) as DnsCallback)(null, [address]);
  };

const stubDualStackDns = (): void => {
  vi.spyOn(dns.Resolver.prototype, 'resolve4').mockImplementation(answerWith('127.0.0.1'));
  vi.spyOn(dns.Resolver.prototype, 'resolve6').mockImplementation(answerWith('::1'));
};

describe('SMTP after the app started without a network', () => {
  let user: GreenMailUser;

  beforeEach(async () => {
    user = await createGreenMailUser();
  });

  afterEach(async () => {
    await deleteGreenMailUser(user);
  });

  it('reaches an IPv4 server by hostname once the network is back', async () => {
    stubDualStackDns();
    const sender = await loadSenderWhileOffline();
    expect(loadModule('nodemailer/lib/shared')).toMatchObject({
      networkInterfaces: offlineInterfaces(),
    });
    expect(os.networkInterfaces()).not.toEqual(offlineInterfaces());

    const account = buildAccount(user);
    const smtp = { ...greenmailSmtp, host: 'localhost' };
    const sent = await sender.send(
      { ...account, settings: { ...account.settings, smtp } },
      passwordCredentials(user),
      buildOutgoing(user.email),
    );

    expect(sent.acceptedRecipients).toEqual([user.email]);
  });
});
