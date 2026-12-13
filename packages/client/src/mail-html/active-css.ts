const ACTIVE_CSS: readonly RegExp[] = [
  /url\(/gi,
  /image-set\(/gi,
  /expression/gi,
  /-webkit-user-modify/gi,
  /-moz-binding/gi,
  /behavior/gi,
  /@import/gi,
];

const countOf = (text: string, pattern: RegExp): number => text.match(pattern)?.length ?? 0;

export const addsActiveCss = (before: string, after: string): boolean =>
  ACTIVE_CSS.some((pattern) => countOf(after, pattern) > countOf(before, pattern));
