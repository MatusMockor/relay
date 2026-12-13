import { asciiLower, cssTrimEnd, cssTrimStart, isCssSpace } from './css-chars';
import { maskCss } from './css-mask';

export interface Declaration {
  readonly property: string;
  readonly value: string;
  readonly start: number;
  readonly end: number;
  readonly valueStart: number;
}

export interface CssToken {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

const BLOCKS = /[{}[\]]/;

interface Range {
  readonly start: number;
  readonly end: number;
}

const splitTopLevel = (text: string, isSeparator: (char: string) => boolean): Range[] | null => {
  const ranges: Range[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let index = 0; index < text.length && depth >= 0; index += 1) {
    const char = text.charAt(index);
    if (quote !== null) {
      index += char === '\\' ? 1 : 0;
      quote = char === quote ? null : quote;
      continue;
    }
    if (char === '\\') {
      index += 1;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    depth += (char === '(' ? 1 : 0) - (char === ')' ? 1 : 0);
    if (depth === 0 && isSeparator(char)) {
      ranges.push({ start, end: index });
      start = index + 1;
    }
  }
  ranges.push({ start, end: text.length });
  return depth === 0 && quote === null ? ranges : null;
};

const declarationOf = (masked: string, { start, end }: Range): Declaration[] => {
  const part = masked.slice(start, end);
  const colon = part.indexOf(':');
  const name = colon < 0 ? '' : part.slice(0, colon);
  const property = cssTrimEnd(cssTrimStart(name));
  if (property === '') {
    return [];
  }
  const rest = part.slice(colon + 1);
  const valueStart = start + colon + 1 + (rest.length - cssTrimStart(rest).length);
  const valueEnd = start + colon + 1 + cssTrimEnd(rest).length;
  return [
    {
      property: asciiLower(property),
      value: masked.slice(valueStart, Math.max(valueStart, valueEnd)),
      start: start + name.length - cssTrimStart(name).length,
      end: Math.max(valueStart, valueEnd),
      valueStart,
    },
  ];
};

export const parseDeclarations = (text: string): Declaration[] | null => {
  const masked = maskCss(text);
  const ranges =
    masked === null || BLOCKS.test(masked) ? null : splitTopLevel(masked, (char) => char === ';');
  if (masked === null || ranges === null) {
    return null;
  }
  const declarations = ranges.flatMap((range) => declarationOf(masked, range));
  return declarations.some(({ property }) => property.includes('\\')) ? null : declarations;
};

export const tokenSpans = (value: string): CssToken[] | null =>
  splitTopLevel(value, (char) => char === ',' || isCssSpace(char))
    ?.filter(({ start, end }) => end > start)
    .map(({ start, end }) => ({ text: value.slice(start, end), start, end })) ?? null;

export const valueTokens = (value: string): string[] | null =>
  tokenSpans(value)?.map(({ text }) => text) ?? null;
