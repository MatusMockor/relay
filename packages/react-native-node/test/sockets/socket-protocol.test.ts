import { describe, expect, it } from 'vitest';
import { toNodeSocketError } from '../../src/sockets/socket-errors';
import { createSocketLink } from '../../src/sockets/socket-link';
import type { SocketToWorker } from '../../src/sockets/socket-protocol';

const target = { host: 'imap.relay.test', port: 993 };

describe('socket protocol', () => {
  it('drops a malformed socket message', () => {
    const logs: string[] = [];
    const received: SocketToWorker[] = [];
    const link = createSocketLink(
      () => undefined,
      (level, line) => logs.push(`${level} ${line}`),
    );
    const id = link.open((message) => received.push(message));

    expect(() => {
      link.receive({ type: 'data', id, data: 'not bytes' });
    }).not.toThrow();
    link.receive({ type: 'closed', id });

    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/^warn Dropped malformed socket message/);
    expect(received).toEqual([{ type: 'closed', id }]);
  });

  it('maps iOS error strings to Node codes', () => {
    const cases: readonly (readonly [string, string, string])[] = [
      ['Connection refused', 'ECONNREFUSED', 'connect ECONNREFUSED imap.relay.test:993'],
      [
        'nodename nor servname provided, or not known',
        'ENOTFOUND',
        'getaddrinfo ENOTFOUND imap.relay.test',
      ],
      [
        'Attempt to connect to host timed out',
        'ETIMEDOUT',
        'connect ETIMEDOUT imap.relay.test:993',
      ],
      ['Connection reset by peer', 'ECONNRESET', 'read ECONNRESET'],
      [
        'The certificate for this server is invalid',
        'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
        'unable to verify the first certificate',
      ],
      [
        'The operation couldn’t be completed. (kCFStreamErrorDomainSSL error -9813.)',
        'DEPTH_ZERO_SELF_SIGNED_CERT',
        'self-signed certificate',
      ],
      [
        'The operation couldn’t be completed. (kCFStreamErrorDomainSSL error -9807.)',
        'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
        'unable to verify the first certificate',
      ],
    ];

    const mapped = cases.map(([text]) => toNodeSocketError(text, target));

    expect(mapped).toEqual(cases.map(([, code, message]) => ({ code, message })));
    expect(
      toNodeSocketError(
        { code: 'DEPTH_ZERO_SELF_SIGNED_CERT', message: 'self-signed certificate' },
        target,
      ).code,
    ).toBe('DEPTH_ZERO_SELF_SIGNED_CERT');
    expect(toNodeSocketError('Something odd', target)).toEqual({
      code: 'ESOCKET',
      message: 'Something odd',
    });
  });
});
