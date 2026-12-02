import { withoutCssComments } from './css-comments';

export interface Declaration {
  readonly property: string;
  readonly value: string;
}

const WHITESPACE = /\s/;

const splitTopLevel = (text: string, isSeparator: (char: string) => boolean): string[] | null => {
  const parts: string[] = [];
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
      parts.push(text.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(text.slice(start));
  return depth === 0 && quote === null ? parts : null;
};

const declarationOf = (part: string): Declaration[] => {
  const colon = part.indexOf(':');
  if (colon < 0) {
    return [];
  }
  return [{ property: part.slice(0, colon).trim(), value: part.slice(colon + 1).trim() }];
};

const hasEscapedProperty = (declarations: readonly Declaration[]): boolean =>
  declarations.some(({ property }) => property.includes('\\'));

export const parseDeclarations = (text: string): Declaration[] | null => {
  const declarations =
    splitTopLevel(withoutCssComments(text), (char) => char === ';')?.flatMap(declarationOf) ?? null;
  if (declarations === null || hasEscapedProperty(declarations)) {
    return null;
  }
  return declarations;
};

export const serializeDeclarations = (declarations: readonly Declaration[]): string =>
  declarations.map(({ property, value }) => `${property}:${value}`).join(';');

export const valueTokens = (value: string): string[] | null =>
  splitTopLevel(value, (char) => char === ',' || WHITESPACE.test(char))?.filter(
    (token) => token !== '',
  ) ?? null;
