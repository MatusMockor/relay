import { describe, expect, it } from 'vitest';
import { startTlsHost, textOf } from '../support/starttls-host-harness';

describe('SocketHost STARTTLS failures', () => {
  it('refuses an upgrade before the reply is complete', () => {
    const { raw, posted, write, send } = startTlsHost();
    write('A1 STARTTLS\r\n');
    raw.push('A1 O');

    send('upgrade');

    expect(posted).toContainEqual(expect.objectContaining({ type: 'error', code: 'EPROTO' }));
    expect(raw.methods()).toContain('destroy');
    expect(raw.methods()).not.toContain('startTls');
  });

  it('refuses an upgrade when plaintext follows the STARTTLS reply', () => {
    const { raw, posted, write } = startTlsHost();
    write('A1 STARTTLS\r\n');

    raw.push('* CAPABILITY IMAP4rev1\r\nA1 OK Begin TLS\r\n* injected\r\n');

    expect(textOf(posted)).toBe('');
    expect(posted.slice(-2)).toEqual([
      expect.objectContaining({ type: 'error', code: 'EPROTO' }),
      { type: 'closed', id: 1 },
    ]);
    expect(raw.methods()).toContain('destroy');
  });

  it('fails with EPROTO on a STARTTLS reply chunk that is not base64', () => {
    const { raw, posted, write } = startTlsHost();
    write('A1 STARTTLS\r\n');

    expect(() => {
      raw.pushNative('!!!!');
    }).not.toThrow();

    expect(textOf(posted)).toBe('');
    expect(posted.slice(-2)).toEqual([
      expect.objectContaining({ type: 'error', code: 'EPROTO' }),
      { type: 'closed', id: 1 },
    ]);
    expect(raw.methods()).toContain('destroy');
    expect(raw.methods()).not.toContain('startTls');
  });

  it('refuses plaintext that arrives after the complete STARTTLS reply', () => {
    const { raw, posted, write } = startTlsHost();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');

    raw.push('* injected\r\n');

    expect(textOf(posted)).toBe('A1 OK Begin TLS\r\n');
    expect(posted.slice(-2)).toEqual([
      expect.objectContaining({ type: 'error', code: 'EPROTO' }),
      { type: 'closed', id: 1 },
    ]);
  });

  it('ignores a late encrypted-writes signal after a native error', () => {
    const { raw, posted, write, send, types } = startTlsHost();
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
    const { raw, posted, write, send } = startTlsHost();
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

  it('reports a rejected certificate during the upgrade', () => {
    const { raw, posted, write, send } = startTlsHost();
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
    const { raw, posted, write, send } = startTlsHost();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');
    send('upgrade');

    raw.close();

    expect(posted.slice(-2)).toEqual([
      expect.objectContaining({ type: 'error', code: 'ECONNRESET' }),
      { type: 'closed', id: 1 },
    ]);
  });

  it('closes the connection on a plaintext write after the server accepted STARTTLS', () => {
    const { raw, posted, write, writes } = startTlsHost();
    write('A1 STARTTLS\r\n');
    raw.push('A1 OK Begin TLS\r\n');

    write('A2 LOGIN user secret\r\n');

    expect(writes()).toEqual(['A1 STARTTLS\r\n']);
    expect(raw.methods()).not.toContain('startTls');
    expect(posted.slice(-2)).toEqual([
      expect.objectContaining({ type: 'error', code: 'EPROTO' }),
      { type: 'closed', id: 1 },
    ]);
  });

  it('closes the connection on a plaintext write before the STARTTLS reply arrived', () => {
    const { posted, write, writes } = startTlsHost();
    write('A1 STARTTLS\r\n');

    write('A2 LOGIN user secret\r\n');

    expect(writes()).toEqual(['A1 STARTTLS\r\n']);
    expect(posted.at(-2)).toEqual(expect.objectContaining({ type: 'error', code: 'EPROTO' }));
  });

  it('never starts TLS after the IMAP server refused STARTTLS', () => {
    const { raw, posted, write, send } = startTlsHost();
    write('A1 STARTTLS\r\n');
    raw.push('A1 NO TLS unavailable\r\n');

    send('upgrade');

    expect(textOf(posted)).toBe('A1 NO TLS unavailable\r\n');
    expect(raw.methods()).not.toContain('startTls');
    expect(posted.at(-2)).toEqual(expect.objectContaining({ type: 'error', code: 'EPROTO' }));
  });

  it('keeps plaintext after an SMTP 454 refusal', () => {
    const { raw, posted, write, send, writes } = startTlsHost({ port: 3025 });
    write('STARTTLS\r\n');

    raw.push('454 TLS not available\r\n250 extra\r\n');
    write('QUIT\r\n');
    send('upgrade');

    expect(textOf(posted)).toBe('454 TLS not available\r\n250 extra\r\n');
    expect(raw.methods()).toContain('releaseReads');
    expect(writes()).toEqual(['STARTTLS\r\n', 'QUIT\r\n']);
    expect(raw.methods()).not.toContain('startTls');
  });

  it('fails on bytes injected after an accepted SMTP reply in the same chunk', () => {
    const { raw, posted, write, send } = startTlsHost({ port: 3025 });
    write('STARTTLS\r\n');

    raw.push('220 ready\r\n250 AUTH PLAIN\r\n');
    send('upgrade');

    expect(textOf(posted)).toBe('');
    expect(raw.methods()).not.toContain('startTls');
    expect(posted.slice(-2)).toEqual([
      expect.objectContaining({ type: 'error', code: 'EPROTO' }),
      { type: 'closed', id: 1 },
    ]);
  });

  it('fails on bytes injected after the upgrade started and before the handshake verified', () => {
    const { raw, posted, write, send, types } = startTlsHost({ port: 3025 });
    write('STARTTLS\r\n');
    raw.push('220 ready\r\n');
    send('upgrade');

    raw.push('250 AUTH PLAIN\r\n');
    raw.secureNow();

    expect(textOf(posted)).toBe('220 ready\r\n');
    expect(types()).not.toContain('secured');
    expect(posted.slice(-2)).toEqual([
      expect.objectContaining({ type: 'error', code: 'EPROTO' }),
      { type: 'closed', id: 1 },
    ]);
    expect(raw.methods()).toContain('destroy');
  });
});
