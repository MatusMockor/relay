const QUOTES: ReadonlySet<string> = new Set(['"', "'"]);

export interface KeptRange {
  readonly start: number;
  readonly end: number;
}

const stringEnd = (css: string, start: number): number => {
  const quote = css.charAt(start);
  let index = start + 1;
  while (index < css.length && css.charAt(index) !== quote && css.charAt(index) !== '\n') {
    index += css.charAt(index) === '\\' ? 2 : 1;
  }
  return Math.min(css.length, index + 1);
};

export const keptCssRanges = (css: string): KeptRange[] => {
  const ranges: KeptRange[] = [];
  let kept = 0;
  let index = 0;
  while (index < css.length) {
    if (QUOTES.has(css.charAt(index))) {
      index = stringEnd(css, index);
      continue;
    }
    if (!css.startsWith('/*', index)) {
      index += 1;
      continue;
    }
    ranges.push({ start: kept, end: index });
    const end = css.indexOf('*/', index + 2);
    index = end < 0 ? css.length : end + 2;
    kept = index;
  }
  ranges.push({ start: kept, end: css.length });
  return ranges;
};

export const withoutCssComments = (css: string): string =>
  keptCssRanges(css)
    .map(({ start, end }) => css.slice(start, end))
    .join('');
