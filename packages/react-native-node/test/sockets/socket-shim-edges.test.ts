import { describe, expect, it } from 'vitest';
import * as netShim from '../../src/sockets/net-shim';
import { RelaySocket } from '../../src/sockets/relay-socket';
import { toNodeSocketError } from '../../src/sockets/socket-errors';
import { createSocketLink, installSocketLink } from '../../src/sockets/socket-link';
import type { SocketToHost } from '../../src/sockets/socket-protocol';
import * as tlsShim from '../../src/sockets/tls-shim';

const installRecordingLink = () => {
  const sent: SocketToHost[] = [];
  const link = createSocketLink((message) => sent.push(message) > 0);
  installSocketLink(link);
  return { sent, link };
};

const errorOf = (socket: RelaySocket): Promise<unknown> =>
  new Promise((resolve) => {
    socket.once('error', resolve);
  });

describe('net shim isIP', () => {
  it('matches the structure Node requires for IPv6 literals', () => {
    const valid = ['::', '::1', '1:2:3:4:5:6:7:8', 'fe80::1%en0', '::ffff:192.0.2.1', '1::8'];
    const invalid = ['1:2', '1:2:3:4:5:6:7:8:9', '12345::', ':::', '::ffff:999.1.1.1', 'a:b:c'];

    expect(valid.map((input) => netShim.isIP(input))).toEqual(valid.map(() => 6));
    expect(invalid.map((input) => netShim.isIP(input))).toEqual(invalid.map(() => 0));
  });
});

describe('tls shim connect', () => {
  it('lets explicit options win over positional port and host', () => {
    const { sent } = installRecordingLink();

    tlsShim.connect(465, { host: 'mail.example', port: 8465 });

    expect(sent[0]).toEqual(
      expect.objectContaining({ type: 'connect', host: 'mail.example', port: 8465, tls: true }),
    );
  });

  it('fails explicitly when a caller supplies checkServerIdentity', async () => {
    const { sent } = installRecordingLink();

    const socket = tlsShim.connect({
      host: 'mail.example',
      port: 993,
      checkServerIdentity: () => undefined,
    });

    expect(await errorOf(socket)).toMatchObject({ code: 'ERR_TLS_CERT_ALTNAME_INVALID' });
    expect(sent).toEqual([]);
  });
});

describe('RelaySocket edges', () => {
  it('fails an invalid connect request instead of posting it', async () => {
    const { sent } = installRecordingLink();
    const socket = new RelaySocket();

    socket.open({ host: '', port: 993 }, true);

    expect(await errorOf(socket)).toMatchObject({ code: 'ERR_INVALID_ARG_VALUE' });
    expect(socket.connecting).toBe(false);
    expect(sent).toEqual([]);
  });

  it('is no longer connecting once destroyed', async () => {
    const { link } = installRecordingLink();
    const socket = netShim.connect(143, '127.0.0.1');
    const seen = new Promise<boolean>((resolve) => {
      socket.once('error', () => {
        resolve(socket.connecting);
      });
    });

    link.receive({ type: 'error', id: 1, code: 'ECONNREFUSED', message: 'refused' });

    expect(await seen).toBe(false);
  });

  it('does not arm the idle timer after destroy', async () => {
    installRecordingLink();
    const socket = netShim.connect(143, '127.0.0.1');
    socket.destroy();
    let timedOut = false;

    socket.setTimeout(1, () => {
      timedOut = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(timedOut).toBe(false);
  });
});

describe('socket error mapping', () => {
  it('reports an expired certificate message as CERT_HAS_EXPIRED', () => {
    const target = { host: 'imap.relay.test', port: 993 };

    expect(toNodeSocketError('certificate has expired', target)).toEqual({
      code: 'CERT_HAS_EXPIRED',
      message: 'certificate has expired',
    });
    expect(toNodeSocketError('(kCFStreamErrorDomainSSL error -9814.)', target).code).toBe(
      'CERT_HAS_EXPIRED',
    );
  });
});
