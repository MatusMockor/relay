import { randomBytes, randomInt } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import * as netShim from '../../src/sockets/net-shim';
import { SocketHost } from '../../src/sockets/socket-host';
import { createSocketLink, installSocketLink } from '../../src/sockets/socket-link';
import {
  type SocketToHost,
  SocketToHostSchema,
  type SocketToWorker,
} from '../../src/sockets/socket-protocol';
import { startByteSink } from '../support/byte-sink';
import { startRelay } from '../support/relay-harness';
import { scriptedRawSocket } from '../support/scripted-raw-socket';

const CONNECT = { type: 'connect', id: 3, host: 'imap.relay.test', port: 993, tls: false };

const connectedHost = () => {
  const raw = scriptedRawSocket();
  const posted: SocketToWorker[] = [];
  const host = new SocketHost(raw, (message) => posted.push(message) > 0, NO_DEV_TRUST);
  host.receive(CONNECT);
  raw.connectNow();
  return { raw, posted, host };
};

const connectedWorkerSocket = () => {
  const sent: SocketToHost[] = [];
  const logs: string[] = [];
  const link = createSocketLink(
    (message) => sent.push(message) > 0,
    (level, line) => logs.push(`${level} ${line}`),
  );
  installSocketLink(link);
  const socket = netShim.connect(993, 'imap.relay.test');
  link.receive({ type: 'connected', id: 1, authorized: false });
  return { link, socket, sent, logs };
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

  it('drops a chunk outside the base64 alphabet before it reaches the worker socket', () => {
    const { link, socket, logs } = connectedWorkerSocket();
    const received: unknown[] = [];
    socket.on('data', (chunk: unknown) => received.push(chunk));

    link.receive({ type: 'data', id: 1, data: '@@@@' });

    expect(received).toEqual([]);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/^warn Dropped malformed socket message/);
  });

  it('encodes outbound bytes on the worker', async () => {
    const { socket, sent } = connectedWorkerSocket();

    await new Promise<unknown>((resolve) => {
      socket.write(new Uint8Array([0, 255, 10]), resolve);
    });

    expect(sent.filter((message) => message.type === 'write')).toEqual([
      { type: 'write', id: 1, data: 'AP8K', whole: true },
    ]);
    expect(socket.bytesWritten).toBe(3);
    expect(
      SocketToHostSchema.safeParse({ type: 'write', id: 1, data: new Uint8Array(3).buffer })
        .success,
    ).toBe(false);
  });

  it('writes random binary through the host unchanged', async () => {
    const sink = await startByteSink();
    const relay = startRelay(NO_DEV_TRUST);
    const chunks = Array.from({ length: 256 }, () => randomBytes(randomInt(1, 70_001)));
    const socket = netShim.connect(sink.port, '127.0.0.1');
    await new Promise<void>((resolve) => socket.once('connect', resolve));

    chunks.forEach((chunk) => socket.write(chunk));
    socket.end();
    const received = await sink.received;
    relay.close();
    await sink.close();

    expect(received.equals(Buffer.concat(chunks))).toBe(true);
  }, 30_000);

  it('delivers one worker write larger than a socket message byte-equal', async () => {
    const sink = await startByteSink();
    const relay = startRelay(NO_DEV_TRUST);
    const large = randomBytes(20 * 1_048_576);
    const socket = netShim.connect(sink.port, '127.0.0.1');
    await new Promise<void>((resolve) => socket.once('connect', resolve));
    const written = new Promise<unknown>((resolve) => {
      socket.write(large, resolve);
    });

    socket.end();
    const received = await sink.received;
    relay.close();
    await sink.close();

    expect(await written).toBeUndefined();
    expect(received.equals(large)).toBe(true);
    expect(relay.factory.acknowledgedBytes()).toBe(large.byteLength);
    expect(relay.logs).toEqual([]);
  }, 60_000);

  it('acknowledges a write with its decoded length once the native side wrote it', () => {
    const { raw, posted, host } = connectedHost();

    host.receive({
      type: 'write',
      id: 3,
      data: Buffer.from('A1 NOOP\r\n').toString('base64'),
      whole: true,
    });

    expect(posted.filter((message) => message.type === 'written')).toEqual([]);
    raw.acknowledgeWrites(1);
    expect(posted.filter((message) => message.type === 'written')).toEqual([
      { type: 'written', id: 3, bytes: 9 },
    ]);
  });

  it('fails the connection on a fresh TLS reconnect while a plaintext write is pending', () => {
    const { raw, posted, host } = connectedHost();
    host.receive({ type: 'write', id: 3, data: 'AQID', whole: true });

    host.receive({ type: 'upgrade', id: 3, servername: 'imap.relay.test' });
    raw.failWrite(new Error('Socket is closed'));

    expect(raw.methods()).toEqual(['connect', 'write', 'destroy']);
    expect(posted.filter((message) => message.type !== 'connected')).toEqual([
      {
        type: 'error',
        id: 3,
        code: 'EPROTO',
        message: 'Plaintext write still pending at the TLS reconnect',
      },
      { type: 'closed', id: 3 },
    ]);
  });

  it('reconnects with TLS once every plaintext write was acknowledged', () => {
    const { raw, posted, host } = connectedHost();
    host.receive({ type: 'write', id: 3, data: 'AQID', whole: true });
    raw.acknowledgeWrites(1);

    host.receive({ type: 'upgrade', id: 3, servername: 'imap.relay.test' });

    expect(raw.methods()).toEqual(['connect', 'write', 'connect', 'destroy']);
    expect(posted.filter((message) => message.type !== 'connected')).toEqual([
      { type: 'written', id: 3, bytes: 3 },
    ]);
  });
});
