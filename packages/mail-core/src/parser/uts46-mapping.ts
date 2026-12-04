const UTS46_IGNORED: readonly (readonly [number, number])[] = [
  [0x00ad, 0x00ad],
  [0x034f, 0x034f],
  [0x115f, 0x1160],
  [0x17b4, 0x17b5],
  [0x180b, 0x180f],
  [0x200b, 0x200b],
  [0x2060, 0x2064],
  [0x206a, 0x206f],
  [0x3164, 0x3164],
  [0xfe00, 0xfe0f],
  [0xfeff, 0xfeff],
  [0xffa0, 0xffa0],
  [0x1bca0, 0x1bca3],
  [0x1d173, 0x1d17a],
  [0xe0100, 0xe01ef],
];
const IDEOGRAPHIC_FULL_STOPS = /[\u3002\uFF0E\uFF61]/g;

const codePointOf = (character: string): number => character.codePointAt(0) ?? 0;

const isIgnored = (character: string): boolean => {
  const codePoint = codePointOf(character);
  return UTS46_IGNORED.some(([first, last]) => codePoint >= first && codePoint <= last);
};

export const mapUts46Domain = (domain: string): string =>
  Array.from(domain.normalize('NFKC'))
    .filter((character) => !isIgnored(character))
    .map((character) => character.toLowerCase())
    .join('')
    .replace(IDEOGRAPHIC_FULL_STOPS, '.');
