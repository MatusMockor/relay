import { LINE_PROPERTY } from './color-policy';
import type { Rgba } from './css-color';
import { type Declaration, parseDeclarations, serializeDeclarations } from './css-text';
import type { Backdrop } from './dark-colors';
import { darkBackgroundValue, darkLineValue, darkTextValue, solidColorIn } from './dark-values';

interface Painted {
  readonly property: string;
  readonly value: string | null;
}

const TEXT_COLORS: ReadonlySet<string> = new Set(['color', '-webkit-text-fill-color']);
const BACKGROUNDS: ReadonlySet<string> = new Set(['background', 'background-color']);

const nameOf = ({ property }: Painted): string => property.toLowerCase();

const isDeclaration = (painted: Painted): painted is Declaration => painted.value !== null;

const paintOf = (declaration: Declaration, surface: Rgba): Painted => {
  const name = declaration.property.toLowerCase();
  if (BACKGROUNDS.has(name)) {
    return { ...declaration, value: darkBackgroundValue(declaration.value, surface) };
  }
  if (LINE_PROPERTY.test(name)) {
    return { ...declaration, value: darkLineValue(declaration.value, surface) };
  }
  return declaration;
};

const backdropOf = (
  declarations: readonly Declaration[],
  painted: readonly Declaration[],
  fallback: Backdrop,
): Backdrop => {
  const index = painted.findLastIndex((item) => BACKGROUNDS.has(nameOf(item)));
  const after = painted[index]?.value ?? '';
  const color = solidColorIn(after);
  if (color === null) {
    return fallback;
  }
  return after === declarations[index]?.value ? 'own' : color;
};

const textOf = (declaration: Declaration, backdrop: Backdrop): Painted =>
  TEXT_COLORS.has(nameOf(declaration))
    ? { ...declaration, value: darkTextValue(declaration.value, backdrop) }
    : declaration;

export const darkDeclarations = (
  text: string,
  surface: Rgba,
  backdropFallback: Backdrop,
): string | null => {
  const declarations = parseDeclarations(text);
  const painted = declarations?.map((declaration) => paintOf(declaration, surface)) ?? [];
  const solid = painted.filter(isDeclaration);
  if (declarations === null || solid.length < painted.length) {
    return null;
  }
  const backdrop = backdropOf(declarations, solid, backdropFallback);
  const results = solid.map((declaration) => textOf(declaration, backdrop));
  const done = results.filter(isDeclaration);
  if (done.length < results.length) {
    return null;
  }
  if (done.every((declaration, index) => declaration.value === declarations[index]?.value)) {
    return text;
  }
  return serializeDeclarations(done);
};
