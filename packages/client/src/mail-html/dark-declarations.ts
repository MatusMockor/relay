import { LINE_PROPERTY, withoutImportant } from './color-policy';
import type { Rgba } from './css-color';
import { type Declaration, parseDeclarations, serializeDeclarations } from './css-text';
import type { Backdrop } from './dark-colors';
import {
  darkBackgroundValue,
  darkLineValue,
  darkTextValue,
  hasGradient,
  solidColorIn,
} from './dark-values';

interface Painted {
  readonly property: string;
  readonly value: string | null;
}

export interface DarkBlock {
  readonly text: string;
  readonly surface: Backdrop | undefined;
}

const TEXT_COLORS: ReadonlySet<string> = new Set(['color', '-webkit-text-fill-color']);
const COLORED_BACKGROUNDS: ReadonlySet<string> = new Set(['background', 'background-color']);
const BACKGROUNDS: ReadonlySet<string> = new Set([...COLORED_BACKGROUNDS, 'background-image']);

const nameOf = ({ property }: Painted): string => property.toLowerCase();

const isDeclaration = (painted: Painted): painted is Declaration => painted.value !== null;

const isImportant = ({ value }: Declaration): boolean => withoutImportant(value) !== value;

export const declaresText = (declarations: readonly Declaration[]): boolean =>
  declarations.some((declaration) => TEXT_COLORS.has(nameOf(declaration)));

const paintOf = (declaration: Declaration, surface: Rgba, paired: boolean): Painted => {
  const name = nameOf(declaration);
  if (BACKGROUNDS.has(name)) {
    return { ...declaration, value: darkBackgroundValue(declaration.value, surface, paired) };
  }
  if (LINE_PROPERTY.test(name)) {
    return { ...declaration, value: darkLineValue(declaration.value, surface) };
  }
  return declaration;
};

const winningBackground = (declarations: readonly Declaration[]): number => {
  const colored = declarations.flatMap((declaration, index) =>
    COLORED_BACKGROUNDS.has(nameOf(declaration)) ? [{ declaration, index }] : [],
  );
  const winner =
    colored.filter(({ declaration }) => isImportant(declaration)).at(-1) ?? colored.at(-1);
  return winner?.index ?? -1;
};

const surfaceOf = (
  declarations: readonly Declaration[],
  painted: readonly Declaration[],
): Backdrop | undefined => {
  if (painted.some((item) => BACKGROUNDS.has(nameOf(item)) && hasGradient(item.value))) {
    return 'own';
  }
  const index = winningBackground(painted);
  const after = painted[index]?.value ?? '';
  const color = solidColorIn(after);
  if (color === null) {
    return undefined;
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
  inherited: Backdrop,
  textElsewhere = false,
): DarkBlock | null => {
  const declarations = parseDeclarations(text);
  const paired = textElsewhere || (declarations !== null && declaresText(declarations));
  const painted = declarations?.map((item) => paintOf(item, surface, paired)) ?? [];
  const solid = painted.filter(isDeclaration);
  if (declarations === null || solid.length < painted.length) {
    return null;
  }
  const own = surfaceOf(declarations, solid);
  const results = solid.map((declaration) => textOf(declaration, own ?? inherited));
  const done = results.filter(isDeclaration);
  if (done.length < results.length) {
    return null;
  }
  const same = done.every((item, index) => item.value === declarations[index]?.value);
  return { text: same ? text : serializeDeclarations(done), surface: own };
};
