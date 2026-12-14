import { asciiLower, isCssSpace } from './css-chars';

const QUOTES: ReadonlySet<string> = new Set(['"', "'"]);
const NAME_CHAR = /^[A-Za-z0-9_-]$/;
const HEX_ESCAPE = /^[0-9a-fA-F]{1,6}/;

interface Ident {
  readonly end: number;
  readonly escaped: boolean;
}

const isNameChar = (char: string): boolean => NAME_CHAR.test(char) || char.charCodeAt(0) >= 0x80;

const escapeEnd = (css: string, start: number): number => {
  const hex = HEX_ESCAPE.exec(css.slice(start + 1, start + 7))?.[0];
  if (hex === undefined) {
    return start + 2;
  }
  const end = start + 1 + hex.length;
  if (css.startsWith('\r\n', end)) {
    return end + 2;
  }
  return isCssSpace(css.charAt(end)) ? end + 1 : end;
};

const identAt = (css: string, start: number): Ident => {
  let index = start;
  let escaped = false;
  while (index < css.length) {
    const char = css.charAt(index);
    if (char === '\\') {
      escaped = true;
      index = escapeEnd(css, index);
      continue;
    }
    if (!isNameChar(char)) {
      break;
    }
    index += 1;
  }
  return { end: Math.min(css.length, index), escaped };
};

const closingAt = (css: string, start: number, isEnd: (char: string) => boolean): number => {
  let index = start;
  while (index < css.length && !isEnd(css.charAt(index))) {
    index = css.charAt(index) === '\\' ? escapeEnd(css, index) : index + 1;
  }
  return Math.min(css.length, index);
};

const blank = (length: number): string => ' '.repeat(Math.max(0, length));

const enclosed = (css: string, open: number, close: number): string =>
  `${css.charAt(open)}${blank(close - open - 1)}${css.charAt(close)}`;

const isRawUrl = (css: string, name: string, open: number): boolean => {
  if (asciiLower(name) !== 'url') {
    return false;
  }
  let index = open + 1;
  while (isCssSpace(css.charAt(index))) {
    index += 1;
  }
  return !QUOTES.has(css.charAt(index));
};

const commentEnd = (css: string, start: number): number => {
  const end = css.indexOf('*/', start + 2);
  return end < 0 ? css.length : end + 2;
};

const NEWLINES: ReadonlySet<string> = new Set(['\n', '\r', '\f']);

export const maskCss = (css: string): string | null => {
  if (css.includes('\f')) {
    return null;
  }
  const parts: string[] = [];
  let index = 0;
  while (index < css.length) {
    const char = css.charAt(index);
    if (QUOTES.has(char)) {
      const close = closingAt(css, index + 1, (next) => next === char || NEWLINES.has(next));
      if (css.charAt(close) !== char) {
        return null;
      }
      parts.push(enclosed(css, index, close));
      index = close + 1;
      continue;
    }
    if (css.startsWith('/*', index)) {
      const end = commentEnd(css, index);
      parts.push(blank(end - index));
      index = end;
      continue;
    }
    if (char !== '\\' && !isNameChar(char)) {
      parts.push(char);
      index += 1;
      continue;
    }
    const ident = identAt(css, index);
    const name = css.slice(index, ident.end);
    const call = css.charAt(ident.end) === '(';
    if (call && ident.escaped) {
      return null;
    }
    if (!call || !isRawUrl(css, name, ident.end)) {
      parts.push(name);
      index = ident.end;
      continue;
    }
    const close = closingAt(css, ident.end + 1, (next) => next === ')');
    parts.push(name, enclosed(css, ident.end, close));
    index = close + 1;
  }
  return parts.join('');
};
