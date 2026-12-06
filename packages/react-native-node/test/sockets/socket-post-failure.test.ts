import { afterEach, describe, expect, it, vi } from 'vitest';
import { RELAY_WRITE_CREDIT_TIMEOUT_MS } from '../../src/sockets/channel-writer';
import { NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import * as netShim from '../../src/sockets/net-shim';
import type { RelaySocket } from '../../src/sockets/relay-socket';
import { SocketHost } from '../../src/sockets/socket-host';
import { createSocketLink, installSocketLink } from '../../src/sockets/socket-link';
import type { SocketToHost, SocketToWorker } from '../../src/sockets/socket-protocol';
import { relayOverScriptedSocket, settled, writeOutcomes } from '../support/in-process-relay';
import { scriptedRawSocket } from '../support/scripted-raw-socket';
import { RELAY_WRITE_SEGMENT_BYTES } from '../../src/sockets/write-segments';

const WRITE_FAILED = { code: 'EPIPE', message: 'The socket message could not be posted' };
const POST_LOST = { code: 'EPIPE', message: 'A socket message to the worker could not be posted' };
const CREDIT_TIMEOUT = {
  code: 'ETIMEDOUT',
  message: 'The socket host did not acknowledge written data in time',
};
const PARKING_WRITE = 5 * RELAY_WRITE_SEGMENT_BYTES;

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
  afterEach(() => {
    vi.useRealTimers();
  });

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
    expect(posted.map((message) => message.type)).toEqual([
      'connected',
      'written',
      'error',
      'closed',
    ]);
    expect(posted[2]).toEqual({ type: 'error', id: 4, ...POST_LOST });
    expect(logs).toEqual(['warn Failed to post the socket written message for socket 4']);
  });

  it('fails a parked worker write when one acknowledgement could not be posted', async () => {
    let refused = false;
    const { scripted, socket } = relayOverScriptedSocket((message) => {
      if (message.type !== 'written' || refused) {
        return true;
      }
      refused = true;
      return false;
    });
    const errors: unknown[] = [];
    socket.on('error', (error) => errors.push(error));
    const outcomes: unknown[] = [];
    writeOutcomes(socket, Buffer.alloc(PARKING_WRITE), outcomes);
    await settled();
    expect(outcomes).toEqual([]);

    scripted.acknowledgeWrites(1);
    await settled();

    expect(outcomes).toEqual([expect.objectContaining(POST_LOST)]);
    expect(errors).toEqual([expect.objectContaining(POST_LOST)]);
    expect(scripted.methods()).toContain('destroy');
    expect(socket.destroyed).toBe(true);
  });

  it('fails a parked worker write once no message from the host arrives within the bound', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { scripted, socket } = relayOverScriptedSocket((message) => message.type === 'connected');
    socket.on('error', () => undefined);
    const outcomes: unknown[] = [];
    writeOutcomes(socket, Buffer.alloc(PARKING_WRITE), outcomes);
    scripted.acknowledgeWrites(1);

    vi.advanceTimersByTime(RELAY_WRITE_CREDIT_TIMEOUT_MS - 1);
    await settled();
    expect(outcomes).toEqual([]);

    vi.advanceTimersByTime(1);
    await settled();
    expect(outcomes).toEqual([expect.objectContaining(CREDIT_TIMEOUT)]);
    expect(socket.destroyed).toBe(true);
  });

  it('restarts the credit bound on every acknowledgement a parked write receives', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { scripted, socket } = relayOverScriptedSocket();
    socket.on('error', () => undefined);
    const outcomes: unknown[] = [];
    writeOutcomes(socket, Buffer.alloc(100), []);
    writeOutcomes(socket, Buffer.alloc(100), []);
    writeOutcomes(socket, Buffer.alloc(4 * RELAY_WRITE_SEGMENT_BYTES), outcomes);
    const halfway = RELAY_WRITE_CREDIT_TIMEOUT_MS / 2;

    vi.advanceTimersByTime(halfway);
    scripted.acknowledgeWrites(1);
    vi.advanceTimersByTime(halfway + 1);
    await settled();
    expect(outcomes).toEqual([]);

    vi.advanceTimersByTime(halfway);
    await settled();
    expect(outcomes).toEqual([expect.objectContaining(CREDIT_TIMEOUT)]);
  });
});
