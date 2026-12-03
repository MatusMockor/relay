import { describe, expect, it } from 'vitest';
import { createDevTrust, type DevTrust, NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import { SocketHost } from '../../src/sockets/socket-host';
import type { SocketToWorker } from '../../src/sockets/socket-protocol';
import { scriptedRawSocket } from '../support/scripted-raw-socket';
import {
  GREENMAIL_CERT_PEM,
  STARTTLS_CERT_PEM,
  TEST_TRUST_PINS,
} from '../support/test-certificates';

interface Target {
  readonly host?: string;
  readonly port?: number;
  readonly tls?: boolean;
  readonly trust?: DevTrust;
}

const bytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer;

const textOf = (messages: readonly SocketToWorker[]): string =>
  messages
    .map((message) => (message.type === 'data' ? new TextDecoder().decode(message.data) : ''))
    .join('');

const setup = ({
  host = '127.0.0.1',
  port = 3143,
  tls = false,
  trust = NO_DEV_TRUST,
}: Target = {}) => {
  const raw = scriptedRawSocket();
  const posted: SocketToWorker[] = [];
  const socketHost = new SocketHost(raw, (message) => posted.push(message), trust);
  socketHost.receive({ type: 'connect', id: 1, host, port, tls });
  raw.connectNow();
  const write = (text: string): void => {
    socketHost.receive({ type: 'write', id: 1, data: bytes(text) });
  };
  const send = (type: 'upgrade' | 'pause' | 'resume'): void => {
    socketHost.receive(type === 'upgrade' ? { type, id: 1, servername: host } : { type, id: 1 });
  };
  const types = (): string[] => posted.map((message) => message.type);
  return { raw, posted, write, send, types };
};

const after = (methods: string[], marker: string): string[] =>
  methods.slice(methods.lastIndexOf(marker));

describe('SocketHost STARTTLS', () => {
  it('holds reads before writing the STARTTLS command', () => {
    const { raw, write } = setup();

    write('A1 STARTTLS\r\n');

    expect(raw.methods()).toEqual(['connect', 'holdReads', 'write']);
  });

  it('forwards a fragmented STARTTLS reply completely before the upgrade', () => {
    const { raw, posted, write, send, types } = setup();
    write('A1 STARTTLS\r\n');

    raw.push('A1 O');
    raw.push('K Begin TLS\r\n');

    expect(textOf(posted)).toBe('A1 OK Begin TLS\r\n');
    expect(raw.methods().filter((method) => method === 'readNext')).toHaveLength(1);
    expect(after(raw.methods(), 'write')).toEqual(['write', 'readNext']);

    send('upgrade');

    expect(after(raw.methods(), 'write')).toEqual([
      'write',
      'readNext',
      'startTls',
      'releaseReads',
    ]);
    expect(types()).not.toContain('secured');

    raw.secureNow();

    expect(types().at(-1)).toBe('secured');
  });

  it('waits for the last line of a multi-line SMTP reply', () => {
    const { raw, write, send, types } = setup({ port: 3025 });
    write('STARTTLS\r\n');

    raw.push('220-first\r\n');

    expect(raw.methods().filter((method) => method === 'readNext')).toHaveLength(1);

    raw.push('220 ready\r\n');
    send('upgrade');

    expect(raw.methods().filter((method) => method === 'readNext')).toHaveLength(1);
    expect(raw.methods()).toContain('startTls');
    raw.secureNow();
    expect(types()).toEqual(['connected', 'data', 'data', 'secured']);
  });

  it('refuses an upgrade before the reply is complete', () => {
    const { raw, posted, write, send } = setup();
    write('A1 STARTTLS\r\n');
    raw.push('A1 O');

    send('upgrade');

    expect(posted).toContainEqual(expect.objectContaining({ type: 'error', code: 'EPROTO' }));
    expect(raw.methods()).toContain('destroy');
    expect(raw.methods()).not.toContain('startTls');
  });

  it('refuses an upgrade when plaintext follows the STARTTLS reply', () => {
    const { raw, posted, write } = setup();
    write('A1 STARTTLS\r\n');

    raw.push('* CAPABILITY IMAP4rev1\r\nA1 OK Begin TLS\r\n* injected\r\n');

    expect(textOf(posted)).toBe('* CAPABILITY IMAP4rev1\r\nA1 OK Begin TLS\r\n');
    expect(posted.slice(-2)).toEqual([
      expect.objectContaining({ type: 'error', code: 'EPROTO' }),
      { type: 'closed', id: 1 },
    ]);
    expect(raw.methods()).toContain('destroy');
  });

  it('refuses plaintext that arrives after the complete STARTTLS reply', () => {
    const { raw, posted, write } = setup();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');

    raw.push('* injected\r\n');

    expect(textOf(posted)).toBe('A1 OK Begin TLS\r\n');
    expect(posted.slice(-2)).toEqual([
      expect.objectContaining({ type: 'error', code: 'EPROTO' }),
      { type: 'closed', id: 1 },
    ]);
  });

  it('completes an SMTP reply that is a bare status code', () => {
    const { raw, write, send } = setup({ port: 3025 });
    write('STARTTLS\r\n');

    raw.push('220\r\n');
    send('upgrade');

    expect(raw.methods()).toContain('startTls');
  });

  it('queues worker writes until the TLS handshake protects them', () => {
    const { raw, write, send, types } = setup();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');
    send('upgrade');

    write('A2 LOGIN user secret\r\n');

    expect(raw.calls.filter((call) => call.method === 'write')).toHaveLength(1);

    raw.secureNow();

    expect(raw.calls.at(-1)).toEqual({ method: 'write', text: 'A2 LOGIN user secret\r\n' });
    expect(types().at(-1)).toBe('secured');
  });

  it('ignores a late encrypted-writes signal after a native error', () => {
    const { raw, posted, write, send, types } = setup();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');
    send('upgrade');
    write('A2 LOGIN user secret\r\n');

    raw.fail('The certificate for this server is invalid');
    raw.secureNow();

    expect(raw.calls.filter((call) => call.method === 'write')).toHaveLength(1);
    expect(types()).not.toContain('secured');
    expect(posted.at(-1)).toEqual(
      expect.objectContaining({ type: 'error', code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }),
    );
  });

  it('drops queued writes when the TLS handshake fails', () => {
    const { raw, posted, write, send } = setup();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');
    send('upgrade');
    write('A2 LOGIN user secret\r\n');

    raw.fail('The certificate for this server is invalid');
    raw.close();
    raw.secureNow();

    expect(raw.calls.filter((call) => call.method === 'write')).toHaveLength(1);
    expect(posted.slice(-2)).toEqual([
      expect.objectContaining({ type: 'error', code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }),
      { type: 'closed', id: 1 },
    ]);
  });

  it('resumes plain reading when the server refuses STARTTLS', () => {
    const { raw, write } = setup();
    write('A1 STARTTLS\r\n');
    raw.push('A1 NO no tls\r\n');

    write('A2 LOGOUT\r\n');

    expect(raw.methods().slice(-2)).toEqual(['releaseReads', 'write']);
    expect(raw.calls.at(-1)).toEqual({ method: 'write', text: 'A2 LOGOUT\r\n' });
  });

  it('reports a rejected certificate during the upgrade', () => {
    const { raw, posted, write, send } = setup();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');
    send('upgrade');

    raw.fail('The certificate for this server is invalid');
    raw.close();

    const tail = posted.slice(posted.findIndex((message) => message.type === 'data') + 1);
    expect(tail).toEqual([
      expect.objectContaining({ type: 'error', code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }),
      { type: 'closed', id: 1 },
    ]);
  });

  it('ends with ECONNRESET when the server closes mid-handshake', () => {
    const { raw, posted, write, send } = setup();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');
    send('upgrade');

    raw.close();

    expect(posted.slice(-2)).toEqual([
      expect.objectContaining({ type: 'error', code: 'ECONNRESET' }),
      { type: 'closed', id: 1 },
    ]);
  });

  it('closes quietly when the server ends a secured session', () => {
    const { raw, posted, write, send } = setup();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');
    send('upgrade');
    raw.push('* BYE\r\n');

    raw.close();

    expect(posted.filter((message) => message.type === 'error')).toEqual([]);
  });

  it('does not release a socket held for the upgrade on backpressure', () => {
    const { raw, write, send } = setup();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');

    send('pause');
    send('resume');

    expect(raw.methods()).not.toContain('releaseReads');

    send('upgrade');

    expect(after(raw.methods(), 'startTls')).toEqual(['startTls', 'releaseReads']);
  });

  it('passes the pin to the upgrade and to a direct TLS connect', () => {
    const trust = createDevTrust(TEST_TRUST_PINS);
    const starttls = setup({ port: 3587, trust });
    starttls.write('STARTTLS\r\n');
    starttls.raw.push('220 ready\r\n');
    starttls.send('upgrade');
    const direct = setup({ host: 'localhost', port: 3465, trust });

    direct.send('upgrade');

    expect(starttls.raw.calls).toContainEqual({
      method: 'startTls',
      options: { servername: '127.0.0.1', pinnedCertificatePem: STARTTLS_CERT_PEM },
    });
    expect(direct.raw.calls.filter((call) => call.method === 'connect').at(-1)).toEqual({
      method: 'connect',
      options: {
        host: 'localhost',
        port: 3465,
        tls: { servername: 'localhost', pinnedCertificatePem: GREENMAIL_CERT_PEM },
      },
    });
    expect(direct.raw.methods()).toContain('destroy');
  });

  it('passes no pin with NO_DEV_TRUST or for a non-loopback host', () => {
    const untrusted = setup({ port: 3993, tls: true, trust: NO_DEV_TRUST });
    const remote = setup({
      host: 'mail.relay.test',
      port: 3993,
      tls: true,
      trust: createDevTrust(TEST_TRUST_PINS),
    });

    expect(untrusted.raw.calls[0]).toEqual({
      method: 'connect',
      options: { host: '127.0.0.1', port: 3993, tls: { servername: '127.0.0.1' } },
    });
    expect(remote.raw.calls[0]).toEqual({
      method: 'connect',
      options: { host: 'mail.relay.test', port: 3993, tls: { servername: 'mail.relay.test' } },
    });
  });

  it('posts secured once the direct TLS reconnect is established', () => {
    const { raw, send, types } = setup({ port: 3465 });

    send('upgrade');
    raw.connectNow();

    expect(types()).toEqual(['connected', 'secured']);
  });
});
