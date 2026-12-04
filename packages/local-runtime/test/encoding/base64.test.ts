import { describe, expect, it } from 'vitest';
import { decodeBase64, encodeBase64 } from '../../src/encoding/base64';

const LENGTHS = [
  0, 1, 2, 3, 4, 5, 6, 7, 255, 1_000, 6_143, 6_144, 6_145, 12_287, 12_288, 12_289, 65_535, 65_536,
  65_537, 70_000,
];

const seededBytes = (length: number): Uint8Array => {
  let state = (length * 2_654_435_761 + 1) >>> 0;
  return Uint8Array.from({ length }, () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state >>> 24;
  });
};

describe('base64', () => {
  it.each(LENGTHS)('encodes %i seeded bytes like Buffer', (length) => {
    const bytes = seededBytes(length);

    expect(encodeBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  });

  it.each(LENGTHS)('round-trips %i seeded bytes', (length) => {
    const bytes = seededBytes(length);

    expect(decodeBase64(encodeBase64(bytes))).toEqual(bytes);
  });

  it('decodes what Buffer encodes', () => {
    const bytes = seededBytes(70_000);

    expect(decodeBase64(Buffer.from(bytes).toString('base64'))).toEqual(bytes);
  });

  it('encodes every byte value', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, index) => index);

    expect(encodeBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
  });

  it('rejects a character outside the alphabet', () => {
    expect(() => decodeBase64('AP*Q')).toThrow('Invalid base64 character at 2');
  });

  it('rejects a length that cannot come from base64', () => {
    expect(() => decodeBase64('AP8QA')).toThrow('Invalid base64 length');
  });
});
