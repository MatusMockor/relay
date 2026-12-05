import { describe, expect, it } from 'vitest';
import { NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import * as netShim from '../../src/sockets/net-shim';
import { SocketHost } from '../../src/sockets/socket-host';
import { createSocketLink, installSocketLink } from '../../src/sockets/socket-link';
import type { SocketToWorker } from '../../src/sockets/socket-protocol';
import { scriptedRawSocket } from '../support/scripted-raw-socket';

const CONNECT = { type: 'connect', id: 3, host: 'imap.relay.test', port: 993, tls: false };

const connectedHost = () => {
  const raw = scriptedRawSocket();
  const posted: SocketToWorker[] = [];
  const host = new SocketHost(raw, (message) => posted.push(message), NO_DEV_TRUST);
  host.receive(CONNECT);
  raw.connectNow();
  return { raw, posted };
};

const connectedWorkerSocket = () => {
  const link = createSocketLink(() => undefined);
  installSocketLink(link);
  const socket = netShim.connect(993, 'imap.relay.test');
  link.receive({ type: 'connected', id: 1, authorized: false });
  return { link, socket };
};

describe('socket data path', () => {
  it('forwards the native base64 chunk to the worker without decoding it', () => {
    const { raw, posted } = connectedHost();
    const native = Buffer.from('* 1 FETCH (BODY[] {3}\r\nabc)\r\n').toString('base64');

    raw.pushNative(native);

    expect(posted.filter((message) => message.type === 'data')).toEqual([
      { type: 'data', id: 3, data: native },
    ]);
  });

  it('refuses socket data that is not a base64 chunk', () => {
    const { raw, posted } = connectedHost();

    raw.pushNative(new Uint8Array([42, 32, 79, 75]));

    expect(posted.filter((message) => message.type === 'data')).toEqual([]);
    expect(posted).toContainEqual({
      type: 'error',
      id: 3,
      code: 'EPROTO',
      message: 'Unexpected socket data',
    });
  });

  it('decodes base64 chunks into bytes on the worker socket', async () => {
    const { link, socket } = connectedWorkerSocket();
    const received = new Promise<Buffer>((resolve) => {
      socket.once('data', resolve);
    });

    link.receive({ type: 'data', id: 1, data: Buffer.from([0, 255, 13, 10]).toString('base64') });

    expect([...(await received)]).toEqual([0, 255, 13, 10]);
    expect(socket.bytesReceived).toBe(4);
  });

  it('fails the worker socket on a chunk outside the base64 alphabet', async () => {
    const { link, socket } = connectedWorkerSocket();
    socket.on('data', () => undefined);
    const failed = new Promise<unknown>((resolve) => {
      socket.once('error', resolve);
    });

    link.receive({ type: 'data', id: 1, data: '@@@@' });

    expect(await failed).toMatchObject({ code: 'EPROTO', message: 'Malformed socket data' });
    expect(socket.destroyed).toBe(true);
  });
});
