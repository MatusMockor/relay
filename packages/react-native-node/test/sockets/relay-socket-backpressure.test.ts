import { describe, expect, it } from 'vitest';
import { NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import * as netShim from '../../src/sockets/net-shim';
import type { RelaySocket } from '../../src/sockets/relay-socket';
import { SocketHost } from '../../src/sockets/socket-host';
import { createSocketLink, installSocketLink } from '../../src/sockets/socket-link';
import type { SocketToHost } from '../../src/sockets/socket-protocol';
import * as tlsShim from '../../src/sockets/tls-shim';
import { RELAY_WRITE_SEGMENT_BYTES } from '../../src/sockets/write-segments';
import { RELAY_WRITE_WINDOW_BYTES } from '../../src/sockets/write-window';
import { recordingRawSocketFactory } from '../support/recording-raw-socket-factory';
import { scriptedRawSocket } from '../support/scripted-raw-socket';

const KIB = 1024;

const relayOverScriptedSocket = () => {
  const scripted = scriptedRawSocket();
  const factory = recordingRawSocketFactory(scripted);
  const sent: SocketToHost[] = [];
  const link = createSocketLink((message) => {
    sent.push(message);
    host.receive(message);
  });
  const host = new SocketHost(
    factory,
    (message) => {
      link.receive(message);
    },
    NO_DEV_TRUST,
  );
  installSocketLink(link);
  const socket = netShim.connect(3143, '127.0.0.1');
  scripted.connectNow();
  const postedBytes = (): number =>
    sent.reduce(
      (total, message) =>
        message.type === 'write' ? total + Buffer.from(message.data, 'base64').byteLength : total,
      0,
    );
  return { scripted, factory, socket, postedBytes };
};

const settled = async (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

const writeOutcomes = (socket: RelaySocket, chunk: Uint8Array, outcomes: unknown[]): void => {
  socket.write(chunk, (error) => outcomes.push(error ?? 'written'));
};

const closeOf = async (socket: RelaySocket): Promise<void> =>
  new Promise((resolve) => {
    socket.once('close', resolve);
  });

describe('relay socket write backpressure', () => {
  it('never posts past the window', async () => {
    const { scripted, factory, socket } = relayOverScriptedSocket();
    const outcomes: unknown[] = [];

    writeOutcomes(socket, Buffer.alloc(1024 * KIB, 7), outcomes);
    await settled();

    expect(scripted.written).toHaveLength(4);
    scripted.acknowledgeWrites(1);
    expect(scripted.written).toHaveLength(5);
    for (let acknowledged = 1; acknowledged < 11; acknowledged += 1) {
      scripted.acknowledgeWrites(1);
    }
    await settled();
    expect(scripted.written).toHaveLength(15);
    expect(outcomes).toEqual([]);
    scripted.acknowledgeWrites(1);
    await settled();
    expect(scripted.written).toHaveLength(16);
    expect(outcomes).toEqual(['written']);
    scripted.acknowledgeWrites(scripted.heldWrites());
    expect(scripted.written.map((data) => Buffer.from(data, 'base64').byteLength)).toEqual(
      Array.from({ length: 16 }, () => RELAY_WRITE_SEGMENT_BYTES),
    );
    expect(factory.acknowledgedBytes()).toBe(1024 * KIB);
    expect(factory.peakUnacknowledgedBytes()).toBeGreaterThan(0);
    expect(factory.peakUnacknowledgedBytes()).toBeLessThanOrEqual(RELAY_WRITE_WINDOW_BYTES);
  });

  it('keeps writing while under the window', async () => {
    const { scripted, socket } = relayOverScriptedSocket();
    const outcomes: unknown[] = [];

    writeOutcomes(socket, Buffer.alloc(64 * KIB, 1), outcomes);
    writeOutcomes(socket, Buffer.alloc(64 * KIB, 2), outcomes);
    writeOutcomes(socket, Buffer.alloc(64 * KIB, 3), outcomes);
    await settled();

    expect(outcomes).toEqual(['written', 'written', 'written']);
    expect(scripted.written).toHaveLength(3);
    expect(scripted.heldWrites()).toBe(3);
  });

  it('keeps credit across the upgrade', async () => {
    const { scripted, factory, socket, postedBytes } = relayOverScriptedSocket();
    socket.on('data', () => undefined);
    scripted.push('* OK ready\r\n');
    socket.write(Buffer.alloc(200 * KIB, 9));
    socket.write('A1 STARTTLS\r\n');
    scripted.push('A1 OK Begin TLS\r\n');
    await settled();
    const plaintextBytes = postedBytes();
    const secure = tlsShim.connect({ socket, host: '127.0.0.1' });
    const outcomes: unknown[] = [];

    writeOutcomes(secure, Buffer.alloc(128 * KIB, 5), outcomes);
    await settled();

    expect(plaintextBytes).toBe(200 * KIB + 13);
    expect(postedBytes()).toBe(plaintextBytes);
    scripted.acknowledgeWrites(1);
    expect(postedBytes()).toBe(plaintextBytes + 64 * KIB);
    expect(outcomes).toEqual([]);
    scripted.acknowledgeWrites(1);
    await settled();
    expect(postedBytes()).toBe(plaintextBytes + 128 * KIB);
    expect(outcomes).toEqual(['written']);
    expect(scripted.written).toHaveLength(5);
    scripted.secureNow();
    expect(scripted.written).toHaveLength(7);
    scripted.acknowledgeWrites(scripted.heldWrites());
    expect(factory.acknowledgedBytes()).toBe(plaintextBytes + 128 * KIB);
    expect(factory.peakUnacknowledgedBytes()).toBeLessThanOrEqual(RELAY_WRITE_WINDOW_BYTES);
  });

  it('fails parked writes when the socket closes', async () => {
    const { scripted, socket } = relayOverScriptedSocket();
    const outcomes: unknown[] = [];
    const errors: unknown[] = [];
    socket.on('error', (error) => errors.push(error));
    const closed = closeOf(socket);
    writeOutcomes(socket, Buffer.alloc(320 * KIB), outcomes);
    await settled();

    scripted.close();
    await closed;

    expect(scripted.written).toHaveLength(4);
    expect(outcomes).toEqual([expect.objectContaining({ code: 'ECONNRESET' })]);
    expect(errors).toEqual([outcomes[0]]);
  });

  it('fails the connection when the native write reports an error', async () => {
    const { scripted, socket } = relayOverScriptedSocket();
    const outcomes: unknown[] = [];
    const errors: unknown[] = [];
    socket.on('error', (error) => errors.push(error));
    const closed = closeOf(socket);
    writeOutcomes(socket, Buffer.alloc(320 * KIB), outcomes);
    await settled();

    scripted.failWrite(new Error('Broken pipe'));
    await closed;

    expect(errors).toEqual([expect.objectContaining({ code: 'EPIPE', message: 'Broken pipe' })]);
    expect(outcomes).toEqual([expect.any(Error)]);
    expect(scripted.written).toHaveLength(4);
    expect(scripted.methods().at(-1)).toBe('destroy');
  });
});
