import { extensionFor } from './content-type-extension';

const MAX_CHARACTERS = 120;
const MAX_BYTES = 240;
const FALLBACK_NAME = 'priloha';
const UNNAMED = 'Príloha bez názvu';
const UNSAFE_CHARACTERS = /[\p{Cc}\u061C\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu;
const PATH_SEPARATORS = /[/\\:]/g;
const EXTENSION = /\.[^.]{1,16}$/;
const EDGE_CHARACTERS = new Set(['.', ' ']);

const byteLength = (text: string): number => new TextEncoder().encode(text).byteLength;

const isLoneSurrogate = (character: string): boolean => {
  const code = character.charCodeAt(0);
  return character.length === 1 && code >= 0xd800 && code <= 0xdfff;
};

const withoutLoneSurrogates = (name: string): string =>
  Array.from(name)
    .filter((character) => !isLoneSurrogate(character))
    .join('');

const withoutUnsafeCharacters = (name: string): string =>
  withoutLoneSurrogates(name).replace(UNSAFE_CHARACTERS, '').replace(/\s+/g, ' ').trim();

const withoutEdgeDots = (name: string): string => {
  let start = 0;
  let end = name.length;
  while (start < end && EDGE_CHARACTERS.has(name.charAt(start))) {
    start += 1;
  }
  while (end > start && EDGE_CHARACTERS.has(name.charAt(end - 1))) {
    end -= 1;
  }
  return name.slice(start, end);
};

const cleaned = (name: string): string =>
  withoutEdgeDots(
    withoutUnsafeCharacters(name.replace(PATH_SEPARATORS, '')).replace(/\.{2,}/g, '.'),
  );

const fits = (base: readonly string[], extension: string): boolean =>
  base.length + Array.from(extension).length <= MAX_CHARACTERS &&
  byteLength(`${base.join('')}${extension}`) <= MAX_BYTES;

const trimmed = (name: string): string => {
  const match = EXTENSION.exec(name);
  const extension = match === null || match.index === 0 ? '' : match[0];
  const base = Array.from(name.slice(0, name.length - extension.length)).slice(0, MAX_CHARACTERS);
  while (base.length > 0 && !fits(base, extension)) {
    base.pop();
  }
  return `${base.join('')}${extension}`;
};

const fallbackName = (contentType: string): string => {
  const extension = extensionFor(contentType);
  return extension === null ? FALLBACK_NAME : `${FALLBACK_NAME}.${extension}`;
};

export const safeFilename = (name: string | null, contentType: string): string => {
  const safe = trimmed(cleaned(name ?? ''));
  if (safe === '') {
    return fallbackName(contentType);
  }
  return safe;
};

export const displayFilename = (name: string | null): string => {
  const visible = withoutUnsafeCharacters(name ?? '');
  if (visible === '') {
    return UNNAMED;
  }
  return visible;
};
