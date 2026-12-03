import { describe, expect, it } from 'vitest';
import { decodeBase64, encodeBase64 } from '../../src/encoding/base64';

const LENGTHS = [0, 1, 2, 3, 4, 5, 6, 7, 255, 1_000, 32_767, 65_535, 65_536, 65_537, 70_000];

const randomBytes = (length: number): Uint8Array =>
  Uint8Array.from({ length }, () => Math.floor(Math.random() * 256));

describe('base64', () => {
  it.each(LENGTHS)('encodes %i random bytes like Buffer', (length) => {
    const bytes = randomBytes(length);

    expect(encodeBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  });

  it.each(LENGTHS)('round-trips %i random bytes', (length) => {
    const bytes = randomBytes(length);

    expect(decodeBase64(encodeBase64(bytes))).toEqual(bytes);
  });

  it('decodes what Buffer encodes', () => {
    const bytes = randomBytes(70_000);

    expect(decodeBase64(Buffer.from(bytes).toString('base64'))).toEqual(bytes);
  });
});
