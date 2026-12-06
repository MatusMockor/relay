import { describe, expect, it } from 'vitest';
import { NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import * as netShim from '../../src/sockets/net-shim';
import type { RelaySocket } from '../../src/sockets/relay-socket';
import { SocketHost } from '../../src/sockets/socket-host';
import { createSocketLink, installSocketLink } from '../../src/sockets/socket-link';
import type { SocketToHost, SocketToWorker } from '../../src/sockets/socket-protocol';
import { scriptedRawSocket } from '../support/scripted-raw-socket';

const WRITE_FAILED = { code: 'EPIPE', message: 'The socket message could not be posted' };

const workerSocketFailingOn = (failing: SocketToHost['type']) => {
  const sent: SocketToHost[] = [];
  const logs: string[] = [];
  const link = createSocketLink(
    (message) => {
      if (message.type === failing) {
        return false;
      }
      sent.push(message);
      return true;
    },
    (level, line) => logs.push(`${level} ${line}`),
  );
  installSocketLink(link);
  const socket = netShim.connect(993, 'imap.relay.test');
  link.receive({ type: 'connected', id: 1, authorized: false });
  return { socket, sent, logs };
};

const outcomeOf = (socket: RelaySocket, chunk: Uint8Array): Promise<unknown> =>
  new Promise((resolve) => {
    socket.write(chunk, (error) => {
      resolve(error ?? 'written');
    });
  });

const errorOf = (socket: RelaySocket): Promise<unknown> =>
  new Promise((resolve) => {
    socket.once('error', resolve);
  });

describe('socket post failures', () => {
  it('fails a write whose segment the link could not post', async () => {
    const { socket, sent, logs } = workerSocketFailingOn('write');
    const failed = errorOf(socket);

    const outcome = await outcomeOf(socket, Buffer.from('A1 NOOP\r\n'));

    expect(outcome).toMatchObject(WRITE_FAILED);
    expect(await failed).toMatchObject(WRITE_FAILED);
    expect(sent.map((message) => message.type)).toEqual(['connect', 'destroy']);
    expect(logs).toEqual(['warn Failed to post the socket write message for socket 1']);
  });

  it('fails the socket when a flow message could not be posted', async () => {
    const { socket } = workerSocketFailingOn('end');
    const failed = errorOf(socket);

    socket.end();

    expect(await failed).toMatchObject(WRITE_FAILED);
  });

  it('drops the native connection when a message to the worker could not be posted', () => {
    const raw = scriptedRawSocket();
    const posted: SocketToWorker[] = [];
    const logs: string[] = [];
    const host = new SocketHost(
      raw,
      (message) => {
        posted.push(message);
        return message.type !== 'written';
      },
      NO_DEV_TRUST,
      (level, line) => logs.push(`${level} ${line}`),
    );
    host.receive({ type: 'connect', id: 4, host: 'imap.relay.test', port: 993, tls: false });
    raw.connectNow();
    host.receive({ type: 'write', id: 4, data: 'AQID', whole: true });

    raw.acknowledgeWrites(1);
    raw.push('* late\r\n');

    expect(raw.methods()).toEqual(['connect', 'write', 'destroy']);
    expect(posted.map((message) => message.type)).toEqual(['connected', 'written']);
    expect(logs).toEqual(['warn Failed to post the socket written message for socket 4']);
  });
});
