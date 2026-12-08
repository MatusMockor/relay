import { describe, expect, it } from 'vitest';
import { createDevRoutes } from '../../src/sockets/dev-routes';
import { createDevTrust, NO_DEV_TRUST } from '../../src/sockets/dev-trust';
import { after, startTlsHost, textOf } from '../support/starttls-host-harness';
import {
  GREENMAIL_CERT_PEM,
  STARTTLS_CERT_PEM,
  TEST_TRUST_PINS,
} from '../support/test-certificates';

describe('SocketHost STARTTLS upgrade', () => {
  it('holds reads before writing the STARTTLS command', () => {
    const { raw, write } = startTlsHost();

    write('A1 STARTTLS\r\n');

    expect(raw.methods()).toEqual(['connect', 'holdReads', 'write']);
  });

  it('forwards a fragmented STARTTLS reply completely before the upgrade', () => {
    const { raw, posted, write, send, types } = startTlsHost();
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
    const { raw, write, send, types } = startTlsHost({ port: 3025 });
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

  it('completes an SMTP reply that is a bare status code', () => {
    const { raw, write, send } = startTlsHost({ port: 3025 });
    write('STARTTLS\r\n');

    raw.push('220\r\n');
    send('upgrade');

    expect(raw.methods()).toContain('startTls');
  });

  it('queues worker writes until the TLS handshake protects them', () => {
    const { raw, write, send, types } = startTlsHost();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');
    send('upgrade');

    write('A2 LOGIN user secret\r\n');

    expect(raw.calls.filter((call) => call.method === 'write')).toHaveLength(1);

    raw.secureNow();

    expect(raw.calls.at(-1)).toEqual({ method: 'write', text: 'A2 LOGIN user secret\r\n' });
    expect(types().at(-1)).toBe('secured');
  });

  it('resumes plain reading when the server refuses STARTTLS', () => {
    const { raw, write } = startTlsHost();
    write('A1 STARTTLS\r\n');
    raw.push('A1 NO no tls\r\n');

    write('A2 LOGOUT\r\n');

    expect(raw.methods().slice(-2)).toEqual(['releaseReads', 'write']);
    expect(raw.calls.at(-1)).toEqual({ method: 'write', text: 'A2 LOGOUT\r\n' });
  });

  it('closes quietly when the server ends a secured session', () => {
    const { raw, posted, write, send } = startTlsHost();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');
    send('upgrade');
    raw.secureNow();
    raw.push('* BYE\r\n');

    raw.close();

    expect(posted.filter((message) => message.type === 'error')).toEqual([]);
    expect(textOf(posted)).toBe('A1 OK Begin TLS\r\n* BYE\r\n');
  });

  it('does not release a socket held for the upgrade on backpressure', () => {
    const { raw, write, send } = startTlsHost();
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
    const starttls = startTlsHost({ port: 3587, trust });
    starttls.write('STARTTLS\r\n');
    starttls.raw.push('220 ready\r\n');
    starttls.send('upgrade');
    const direct = startTlsHost({ host: 'localhost', port: 3465, trust });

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

  it('upgrades a routed connection with the loopback name and its pin', () => {
    const routed = startTlsHost({
      host: 'smtp.gmail.com',
      port: 587,
      trust: createDevTrust(TEST_TRUST_PINS),
      routes: createDevRoutes([
        { from: { host: 'smtp.gmail.com', port: 587 }, to: { host: '127.0.0.1', port: 3587 } },
      ]),
    });
    routed.write('STARTTLS\r\n');
    routed.raw.push('220 ready\r\n');

    routed.send('upgrade');

    expect(routed.raw.calls[0]).toEqual({
      method: 'connect',
      options: { host: '127.0.0.1', port: 3587 },
    });
    expect(routed.raw.calls).toContainEqual({
      method: 'startTls',
      options: { servername: '127.0.0.1', pinnedCertificatePem: STARTTLS_CERT_PEM },
    });
  });

  it('passes no pin with NO_DEV_TRUST or for a non-loopback host', () => {
    const untrusted = startTlsHost({ port: 3993, tls: true, trust: NO_DEV_TRUST });
    const remote = startTlsHost({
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
    const { raw, send, types } = startTlsHost({ port: 3465 });

    send('upgrade');
    raw.connectNow();

    expect(types()).toEqual(['connected', 'secured']);
  });

  it('passes a large write through as the same string without arming a watch', () => {
    const { raw, writeBase64, types } = startTlsHost();
    const large = Buffer.alloc(49_152, 'A1 STARTTLS\r\n').toString('base64');

    writeBase64(large);

    expect(raw.written).toEqual([large]);
    expect(raw.methods()).toEqual(['connect', 'write']);
    expect(types()).toEqual(['connected']);
  });

  it('arms no watch from a segment that is not a whole write', () => {
    const { raw, writeBase64, types } = startTlsHost();
    const segment = Buffer.from('A1 STARTTLS\r\n').toString('base64');

    writeBase64(segment, false);
    raw.push('A1 OK Begin TLS\r\n');

    expect(raw.written).toEqual([segment]);
    expect(raw.methods()).toEqual(['connect', 'write']);
    expect(types()).toEqual(['connected', 'data']);
  });

  it('closes cleanly when the server ends the session right after the verified upgrade', () => {
    const { raw, posted, write, send } = startTlsHost();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');
    send('upgrade');
    raw.secureNow();

    raw.close();

    expect(posted.filter((message) => message.type === 'error')).toEqual([]);
    expect(posted.at(-1)).toEqual({ type: 'closed', id: 1 });
  });
});
