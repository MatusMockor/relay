const NAMED: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  hellip: '…',
  middot: '·',
  times: '×',
  rarr: '→',
  larr: '←',
  copy: '©',
  euro: '€',
};
const ENTITY = /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi;
const MAX_CODE_POINT = 0x10ffff;

const characterAt = (code: number): string | null =>
  code > 0 && code <= MAX_CODE_POINT ? String.fromCodePoint(code) : null;

export const decodeEntities = (text: string): string =>
  text.replace(ENTITY, (raw: string, decimal?: string, hex?: string, name?: string) => {
    if (decimal !== undefined) {
      return characterAt(Number.parseInt(decimal, 10)) ?? raw;
    }
    if (hex !== undefined) {
      return characterAt(Number.parseInt(hex, 16)) ?? raw;
    }
    return NAMED[name ?? ''] ?? raw;
  });
