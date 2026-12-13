const QUOTES: ReadonlySet<string> = new Set(['"', "'"]);

const stringEnd = (css: string, start: number): number => {
  const quote = css.charAt(start);
  let index = start + 1;
  while (index < css.length && css.charAt(index) !== quote && css.charAt(index) !== '\n') {
    index += css.charAt(index) === '\\' ? 2 : 1;
  }
  return Math.min(css.length, index + 1);
};

export const withoutCssComments = (css: string): string => {
  const parts: string[] = [];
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
    const end = css.indexOf('*/', index + 2);
    const next = end < 0 ? css.length : end + 2;
    parts.push(css.slice(kept, index), ' '.repeat(next - index));
    index = next;
    kept = index;
  }
  parts.push(css.slice(kept));
  return parts.join('');
};
