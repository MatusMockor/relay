import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RelaySocket } from '../../src/sockets/relay-socket';
import * as tlsShim from '../../src/sockets/tls-shim';
import { RELAY_WRITE_SEGMENT_BYTES } from '../../src/sockets/write-segments';
import {
  closeOf,
  relayOverScriptedSocket,
  settled,
  writeOutcomes,
} from '../support/in-process-relay';

const PARKING_WRITE = 5 * RELAY_WRITE_SEGMENT_BYTES;

const errorsOf = (socket: RelaySocket): unknown[] => {
  const errors: unknown[] = [];
  socket.on('error', (error) => errors.push(error));
  return errors;
};

const upgradedRelay = () => {
  const relay = relayOverScriptedSocket();
  relay.socket.on('data', () => undefined);
  relay.scripted.push('* OK ready\r\n');
  relay.socket.write('A1 STARTTLS\r\n');
  relay.scripted.push('A1 OK Begin TLS\r\n');
  const secure = tlsShim.connect({ socket: relay.socket, host: '127.0.0.1' });
  relay.scripted.secureNow();
  return { ...relay, secure };
};

describe('relay socket write edges', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('arms no STARTTLS watch from the last segment of a large write', async () => {
    const { scripted, socket, sent } = relayOverScriptedSocket();
    socket.on('data', () => undefined);
    scripted.push('* OK ready\r\n');
    const tail = Buffer.from('A1 STARTTLS\r\n');

    socket.write(Buffer.concat([Buffer.alloc(RELAY_WRITE_SEGMENT_BYTES, 0x61), tail]));
    socket.write('A2 NOOP\r\n');
    await settled();

    expect(sent.flatMap((message) => (message.type === 'write' ? [message.whole] : []))).toEqual([
      false,
      false,
      true,
    ]);
    expect(scripted.written).toHaveLength(3);
    expect(scripted.written[1]).toBe(tail.toString('base64'));
    expect(scripted.methods()).not.toContain('holdReads');
    expect(socket.destroyed).toBe(false);
  });

  it('fails a parked write without an error event when destroyed without an error', async () => {
    const { socket } = relayOverScriptedSocket();
    const errors = errorsOf(socket);
    const outcomes: unknown[] = [];
    writeOutcomes(socket, Buffer.alloc(PARKING_WRITE), outcomes);
    await settled();
    const closed = closeOf(socket);

    socket.destroy();
    await closed;

    expect(outcomes).toEqual([expect.objectContaining({ code: 'ECONNRESET' })]);
    expect(errors).toEqual([]);
  });

  it('leaves a parked secure write to the secure socket when the plaintext socket is destroyed', async () => {
    const { socket, secure } = upgradedRelay();
    const errors = errorsOf(secure);
    const outcomes: unknown[] = [];
    writeOutcomes(secure, Buffer.alloc(PARKING_WRITE), outcomes);
    await settled();
    const closed = closeOf(secure);

    socket.destroy();
    await closed;

    expect(outcomes).toEqual([expect.objectContaining({ code: 'ECONNRESET' })]);
    expect(errors).toEqual([]);
  });

  it('refuses a TLS upgrade while a plaintext write still has unposted segments', async () => {
    const { scripted, socket, sent } = relayOverScriptedSocket();
    const outcomes: unknown[] = [];
    writeOutcomes(socket, Buffer.alloc(PARKING_WRITE), outcomes);
    await settled();
    const plainErrors = errorsOf(socket);

    const secure = tlsShim.connect({ socket, host: '127.0.0.1' });
    const secureErrors = errorsOf(secure);
    scripted.acknowledgeWrites(4);
    await settled();

    const refusal = { code: 'EPROTO', message: 'Cannot upgrade a socket while a write is pending' };
    expect(outcomes).toMatchObject([refusal]);
    expect(plainErrors).toMatchObject([refusal]);
    expect(secureErrors).toMatchObject([refusal]);
    expect(sent.map((message) => message.type)).not.toContain('upgrade');
    expect(scripted.written).toHaveLength(4);
  });

  it('keeps the idle timeout from firing while acknowledgements show progress', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { scripted, socket } = relayOverScriptedSocket();
    const timeouts: string[] = [];
    socket.setTimeout(1_000, () => timeouts.push('timeout'));
    socket.write(Buffer.alloc(PARKING_WRITE));

    vi.advanceTimersByTime(800);
    scripted.acknowledgeWrites(1);
    vi.advanceTimersByTime(800);
    scripted.acknowledgeWrites(1);
    vi.advanceTimersByTime(800);

    expect(timeouts).toEqual([]);
    vi.advanceTimersByTime(300);
    expect(timeouts).toEqual(['timeout']);
  });
});
