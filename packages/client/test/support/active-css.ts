const ACTIVE_CSS: readonly (readonly [string, RegExp])[] = [
  ['url(', /url\(/gi],
  ['image-set(', /image-set\(/gi],
  ['expression', /expression/gi],
  ['-webkit-user-modify', /-webkit-user-modify/gi],
  ['-moz-binding', /-moz-binding/gi],
  ['behavior', /behavior/gi],
  ['@import', /@import/gi],
];

const countOf = (text: string, pattern: RegExp): number => text.match(pattern)?.length ?? 0;

export const newActiveCss = (input: string, output: string): string[] =>
  ACTIVE_CSS.filter(([, pattern]) => countOf(output, pattern) > countOf(input, pattern)).map(
    ([name]) => name,
  );
