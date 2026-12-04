import { describe, expect, it } from 'vitest';
import * as netShim from '../../src/sockets/net-shim';
import { createSocketLink, installSocketLink } from '../../src/sockets/socket-link';
import type { SocketToHost } from '../../src/sockets/socket-protocol';

describe('RelaySocket', () => {
  it('fails a write after the server closed the socket', async () => {
    const sent: SocketToHost[] = [];
    const link = createSocketLink((message) => sent.push(message));
    installSocketLink(link);
    const socket = netShim.connect(143, '127.0.0.1');
    socket.on('data', () => undefined);
    const errors: unknown[] = [];
    socket.on('error', (error: unknown) => errors.push(error));
    link.receive({ type: 'connected', id: 1, authorized: false });
    link.receive({ type: 'closed', id: 1 });

    const failure = await new Promise<unknown>((resolve) => {
      socket.write('A1 NOOP\r\n', resolve);
    });

    expect(failure).toMatchObject({ code: 'EPIPE' });
    expect(errors).toEqual([failure]);
    expect(sent.filter((message) => message.type === 'write')).toEqual([]);
  });

  it('destroys open sockets when the link closes', async () => {
    const link = createSocketLink(() => undefined);
    installSocketLink(link);
    const socket = netShim.connect(465, '127.0.0.1');
    socket.setTimeout(60_000);
    link.receive({ type: 'connected', id: 1, authorized: false });
    const closed = new Promise<unknown>((resolve) => {
      socket.once('error', resolve);
    });

    link.closeAll();

    expect(await closed).toMatchObject({ code: 'ECONNRESET' });
    expect(socket.destroyed).toBe(true);
  });
});
