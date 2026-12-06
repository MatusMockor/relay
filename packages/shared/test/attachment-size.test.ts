import { describe, expect, it } from 'vitest';
import { mayFitWhenDecoded, smallestDecodedShareOf } from '../src/domain';

const OPEN_LIMIT = 25_000_000;
const QP_ESCAPES_PER_LINE = 25;
const QP_LINE_OCTETS = 78;

const quotedPrintableSizeOf = (decodedBytes: number): number =>
  Math.ceil(decodedBytes / QP_ESCAPES_PER_LINE) * QP_LINE_OCTETS;

describe('the smallest decoded share of a stored attachment size', () => {
  it('follows the transfer encoding', () => {
    expect(
      ['base64', 'quoted-printable', '7bit', '8bit', 'binary'].map(smallestDecodedShareOf),
    ).toEqual([0.7, 0.3, 1, 1, 1]);
    expect(smallestDecodedShareOf(' Quoted-Printable ')).toBe(0.3);
  });

  it('assumes the smallest share for an unknown or missing encoding', () => {
    expect([null, '', 'x-uuencode', 'constructor'].map(smallestDecodedShareOf)).toEqual([
      0.3, 0.3, 0.3, 0.3,
    ]);
  });

  it('lets a 20 MB quoted-printable attachment through the 25 MB preflight', () => {
    const stored = quotedPrintableSizeOf(20_000_000);

    expect(stored).toBe(62_400_000);
    expect(mayFitWhenDecoded(stored, OPEN_LIMIT, 'quoted-printable')).toBe(true);
    expect(mayFitWhenDecoded(stored, OPEN_LIMIT)).toBe(true);
    expect(mayFitWhenDecoded(stored, OPEN_LIMIT, 'base64')).toBe(false);
  });

  it('refuses only a stored size whose smallest decoded share is over the limit', () => {
    expect(mayFitWhenDecoded(OPEN_LIMIT, OPEN_LIMIT, '7bit')).toBe(true);
    expect(mayFitWhenDecoded(OPEN_LIMIT + 1, OPEN_LIMIT, 'binary')).toBe(false);
    expect(mayFitWhenDecoded(Math.ceil(OPEN_LIMIT / 0.3) + 1, OPEN_LIMIT)).toBe(false);
  });
});
