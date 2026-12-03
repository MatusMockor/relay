import { Buffer as NodeBuffer } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import { Buffer } from '../../src/shims/buffer';

const BYTES = [0xfb, 0xff, 0xbf, 0x00, 0x3e, 0x7f, 0x80, 0x01];

describe('buffer shim', () => {
  it('decodes base64url like Node', () => {
    expect(Buffer.from('aGk', 'base64url').toString()).toBe('hi');
    expect([...Buffer.from('-_-_AD5_gAE', 'base64url')]).toEqual([
      ...NodeBuffer.from('-_-_AD5_gAE', 'base64url'),
    ]);
  });

  it('encodes base64url like Node', () => {
    expect(Buffer.from(BYTES).toString('base64url')).toBe(
      NodeBuffer.from(BYTES).toString('base64url'),
    );
    expect(Buffer.isEncoding('base64url')).toBe(true);
  });

  it('keeps the other encodings working', () => {
    expect(Buffer.from('aGk=', 'base64').toString()).toBe('hi');
    expect(Buffer.from(BYTES).toString('hex')).toBe(NodeBuffer.from(BYTES).toString('hex'));
    expect(Buffer.from(BYTES).toString()).toBe(NodeBuffer.from(BYTES).toString());
  });

  it('returns a Buffer view from subarray', () => {
    const source = Buffer.from([1, 2, 3, 4, 5, 6]);
    const view = source.subarray(1, 5) as Buffer;

    expect(Buffer.isBuffer(view)).toBe(true);
    expect(Object.getPrototypeOf(view)).toBe(Buffer.prototype);
    expect(view.readUInt32BE(0)).toBe(NodeBuffer.from([1, 2, 3, 4, 5, 6]).readUInt32BE(1));
    view[0] = 9;
    expect(source[1]).toBe(9);
  });

  it('concatenates like Node', () => {
    const joined = Buffer.concat([Buffer.from('ab'), Buffer.from([0, 255]), Buffer.from('é')]);
    const expected = NodeBuffer.concat([
      NodeBuffer.from('ab'),
      NodeBuffer.from([0, 255]),
      NodeBuffer.from('é'),
    ]);

    expect(Buffer.isBuffer(joined)).toBe(true);
    expect([...joined]).toEqual([...expected]);
  });

  it('round-trips latin1 like Node', () => {
    const text = 'Žltý kôň čaká ÿ';
    const latin1 = 'café ÿ ©';

    expect(Buffer.from(latin1, 'latin1').toString('latin1')).toBe(latin1);
    expect([...Buffer.from(latin1, 'latin1')]).toEqual([...NodeBuffer.from(latin1, 'latin1')]);
    expect(Buffer.from(text, 'latin1').toString('latin1')).toBe(
      NodeBuffer.from(text, 'latin1').toString('latin1'),
    );
  });
});
