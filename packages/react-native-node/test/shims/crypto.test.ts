import { createHash as nodeCreateHash, createHmac as nodeCreateHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from '../../src/shims/crypto';
import { Buffer } from '../../src/shims/buffer';

const ALGORITHMS = ['md5', 'sha1', 'sha256', 'sha512'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('crypto shim', () => {
  it.each(ALGORITHMS)('hashes with %s like node:crypto', (algorithm) => {
    expect(createHash(algorithm).update('abc').digest('hex')).toBe(
      nodeCreateHash(algorithm).update('abc').digest('hex'),
    );
    expect(createHash(algorithm).update('abc').digest('base64')).toBe(
      nodeCreateHash(algorithm).update('abc').digest('base64'),
    );
  });

  it('hashes chained binary updates like node:crypto', () => {
    const digest = createHash('SHA-256')
      .update(Buffer.from([0, 1, 2]))
      .update('žltý')
      .digest();

    expect(Buffer.isBuffer(digest)).toBe(true);
    expect(digest.toString('hex')).toBe(
      nodeCreateHash('sha256')
        .update(new Uint8Array([0, 1, 2]))
        .update('žltý')
        .digest('hex'),
    );
  });

  it.each(['md5', 'sha256'] as const)('signs with hmac %s like node:crypto', (algorithm) => {
    expect(createHmac(algorithm, 'key').update('msg').digest('hex')).toBe(
      nodeCreateHmac(algorithm, 'key').update('msg').digest('hex'),
    );
  });

  it('rejects an unknown digest', () => {
    expect(() => createHash('whirlpool')).toThrow('Digest method not supported: whirlpool');
  });

  it('returns fresh random bytes', () => {
    const first = randomBytes(32);
    const second = randomBytes(32);

    expect(first).toHaveLength(32);
    expect(Buffer.isBuffer(first)).toBe(true);
    expect(first.equals(second)).toBe(false);
  });

  it('fills random bytes larger than one Web Crypto request', () => {
    const bytes = randomBytes(70_000);

    expect(bytes).toHaveLength(70_000);
    expect(bytes.subarray(65_536).some((byte) => byte !== 0)).toBe(true);
  });

  it('delivers random bytes to a callback', async () => {
    const bytes = await new Promise<Buffer>((resolve) => {
      randomBytes(8, (_error, result) => {
        resolve(result);
      });
    });

    expect(bytes).toHaveLength(8);
  });

  it('creates version 4 UUIDs', () => {
    const uuid = randomUUID();

    expect(uuid).toMatch(UUID);
    expect(randomUUID()).not.toBe(uuid);
  });

  it('compares buffers in constant time like node:crypto', () => {
    expect(timingSafeEqual(Buffer.from('abc'), Buffer.from('abc'))).toBe(true);
    expect(timingSafeEqual(Buffer.from('abc'), Buffer.from('abd'))).toBe(false);
    expect(() => timingSafeEqual(Buffer.from('abc'), Buffer.from('ab'))).toThrow(RangeError);
  });
});
