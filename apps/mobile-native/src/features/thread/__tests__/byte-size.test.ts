import { formatByteSize } from '../byte-size';

describe('formatByteSize', () => {
  it('writes sizes in decimal units with a Slovak decimal comma', () => {
    expect(formatByteSize(512)).toBe('512 B');
    expect(formatByteSize(2_500)).toBe('2,5 kB');
    expect(formatByteSize(1_200_000)).toBe('1,2 MB');
    expect(formatByteSize(25_000_000)).toBe('25 MB');
  });

  it('moves to the next unit when rounding reaches a thousand', () => {
    expect(formatByteSize(999)).toBe('999 B');
    expect(formatByteSize(999_499)).toBe('999 kB');
    expect(formatByteSize(999_950)).toBe('1 MB');
    expect(formatByteSize(999_999_999)).toBe('1 GB');
  });
});
