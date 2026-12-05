import { describe, expect, it } from 'vitest';
import {
  Base64ChunkSchema,
  base64ByteLength,
  base64OfBytes,
  bytesOfBase64,
  decodedChunk,
} from '../../src/sockets/base64-chunk';

const EVERY_BYTE = Uint8Array.from({ length: 256 }, (_, index) => index);

describe('base64 chunks', () => {
  it('decodes every byte value the native socket can deliver', () => {
    const native = Buffer.from(EVERY_BYTE).toString('base64');

    expect([...bytesOfBase64(native)]).toEqual([...EVERY_BYTE]);
    expect(base64OfBytes(EVERY_BYTE)).toBe(native);
  });

  it('encodes more bytes than one String.fromCharCode slice', () => {
    const large = Uint8Array.from({ length: 70_000 }, (_, index) => (index * 31) % 256);

    expect(base64OfBytes(large)).toBe(Buffer.from(large).toString('base64'));
  });

  it('counts decoded bytes from the padded length', () => {
    expect(base64ByteLength('')).toBe(0);
    expect(base64ByteLength('YQ==')).toBe(1);
    expect(base64ByteLength('YWI=')).toBe(2);
    expect(base64ByteLength('YWJj')).toBe(3);
  });

  it('accepts only padded base64 strings as chunks', () => {
    expect(Base64ChunkSchema.safeParse('YWJj').success).toBe(true);
    expect(Base64ChunkSchema.safeParse('YWJ').success).toBe(false);
    expect(Base64ChunkSchema.safeParse(new Uint8Array([1, 2, 3, 4])).success).toBe(false);
  });

  it('reports a chunk outside the base64 alphabet instead of throwing', () => {
    expect(decodedChunk('@@@@')).toBeUndefined();
    expect([...(decodedChunk('YWJj') ?? [])]).toEqual([97, 98, 99]);
  });

  it('rejects malformed base64', () => {
    const malformed = ['AP8K!===', 'A===', 'AP8', 'AP=K', 'AP8K\r\nAA'];

    expect(malformed.map((chunk) => Base64ChunkSchema.safeParse(chunk).success)).toEqual(
      malformed.map(() => false),
    );
  });

  it('accepts valid padded base64', () => {
    const valid = ['', 'AA==', 'AAA=', 'AP8K'];

    expect(valid.map((chunk) => Base64ChunkSchema.safeParse(chunk).success)).toEqual(
      valid.map(() => true),
    );
  });

  it('checks a chunk of the maximum length without overflowing the stack', () => {
    const largest = 'QUJD'.repeat(4_194_304);
    const corrupted = `${largest.slice(0, -4)}Q@==`;

    expect(Base64ChunkSchema.safeParse(largest).success).toBe(true);
    expect(Base64ChunkSchema.safeParse(corrupted).success).toBe(false);
    expect(Base64ChunkSchema.safeParse(`${largest}QUJD`).success).toBe(false);
  });
});
