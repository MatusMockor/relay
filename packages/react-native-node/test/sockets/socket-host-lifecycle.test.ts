import { describe, expect, it } from 'vitest';
import { NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import type { RawSocketFactory } from '../../src/sockets/raw-socket';
import { SocketHost } from '../../src/sockets/socket-host';
import type { SocketToWorker } from '../../src/sockets/socket-protocol';
import { scriptedRawSocket } from '../support/scripted-raw-socket';

const CONNECT = { type: 'connect', id: 7, host: 'imap.relay.test', port: 993, tls: false };

const hostOver = (factory: RawSocketFactory) => {
  const posted: SocketToWorker[] = [];
  const logs: string[] = [];
  const host = new SocketHost(
    factory,
    (message) => posted.push(message) > 0,
    NO_DEV_TRUST,
    (level, line) => logs.push(`${level} ${line}`),
  );
  return { host, posted, logs };
};

describe('SocketHost lifecycle', () => {
  it('reports a native connect that throws', () => {
    const { host, posted } = hostOver(scriptedRawSocket({ throwOn: 'connect' }));

    host.receive(CONNECT);

    expect(posted).toEqual([
      {
        type: 'error',
        id: 7,
        code: 'ECONNREFUSED',
        message: 'connect ECONNREFUSED imap.relay.test:993',
      },
      { type: 'closed', id: 7 },
    ]);
  });

  it('reports a connect that completes synchronously', () => {
    const raw = scriptedRawSocket();
    const { host, posted } = hostOver({
      connect: (options, onConnect) => {
        const socket = raw.connect(options, onConnect);
        onConnect();
        return socket;
      },
    });

    host.receive(CONNECT);
    raw.push('* OK ready\r\n');

    expect(posted.map((message) => message.type)).toEqual(['connected', 'data']);
  });

  it('maps a native error before connect and then closes', () => {
    const raw = scriptedRawSocket();
    const { host, posted } = hostOver(raw);
    host.receive(CONNECT);

    raw.fail('Connection refused');
    raw.close();

    expect(posted).toEqual([
      {
        type: 'error',
        id: 7,
        code: 'ECONNREFUSED',
        message: 'connect ECONNREFUSED imap.relay.test:993',
      },
      { type: 'closed', id: 7 },
    ]);
  });

  it('fails the socket when a native call inside an event handler throws', () => {
    const raw = scriptedRawSocket({ throwOn: 'readNext' });
    const { host, posted } = hostOver(raw);
    host.receive(CONNECT);
    raw.connectNow();
    host.receive({
      type: 'write',
      id: 7,
      data: Buffer.from('A1 STARTTLS\r\n').toString('base64'),
      whole: true,
    });

    raw.push('A1 O');

    expect(posted.map((message) => message.type)).toEqual(['connected', 'error', 'closed']);
    expect(raw.methods()).toContain('destroy');
  });

  it('destroys the native socket when wiring its listeners fails', () => {
    const raw = scriptedRawSocket({ throwOn: 'on' });
    const { host, posted } = hostOver(raw);

    host.receive(CONNECT);

    expect(raw.methods()).toEqual(['connect', 'destroy']);
    expect(posted).toEqual([
      expect.objectContaining({ type: 'error', id: 7 }),
      { type: 'closed', id: 7 },
    ]);
  });

  it('logs a malformed host command', () => {
    const { host, posted, logs } = hostOver(scriptedRawSocket());

    host.receive({ type: 'write', id: 7, data: 'not bytes', whole: true });

    expect(posted).toEqual([]);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/^warn Dropped malformed socket command/);
  });
});
