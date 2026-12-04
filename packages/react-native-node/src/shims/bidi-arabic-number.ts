const ARABIC_NUMBERS: readonly (readonly [number, number])[] = [
  [0x0600, 0x0605],
  [0x0660, 0x0669],
  [0x066b, 0x066c],
  [0x06dd, 0x06dd],
  [0x0890, 0x0891],
  [0x08e2, 0x08e2],
  [0x10d30, 0x10d39],
  [0x10e60, 0x10e7e],
];

export const startsWithArabicNumber = (label: string): boolean => {
  const codePoint = label.codePointAt(0);
  if (codePoint === undefined) {
    return false;
  }
  return ARABIC_NUMBERS.some(([first, last]) => codePoint >= first && codePoint <= last);
};
