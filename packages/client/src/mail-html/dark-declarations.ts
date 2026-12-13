import { LINE_PROPERTY, withoutImportant } from './color-policy';
import type { Rgba } from './css-color';
import { type Declaration, parseDeclarations, serializeDeclarations } from './css-text';
import type { Backdrop } from './dark-colors';
import {
  darkBackgroundValue,
  darkLineValue,
  darkTextValue,
  hasImage,
  solidColorIn,
} from './dark-values';

interface Painted {
  readonly property: string;
  readonly value: string | null;
}

export type BlockSurface = Backdrop | 'clear' | undefined;

export interface DarkBlock {
  readonly text: string;
  readonly surface: BlockSurface;
}

export interface BlockContext {
  readonly surface: Rgba;
  readonly inherited: Backdrop;
  readonly attribute: Backdrop | undefined;
  readonly textElsewhere: boolean;
  readonly imagesAllowed: boolean;
}

const TEXT_COLORS: ReadonlySet<string> = new Set(['color', '-webkit-text-fill-color']);
const COLORS: ReadonlySet<string> = new Set(['background', 'background-color']);
const IMAGES: ReadonlySet<string> = new Set(['background', 'background-image']);
const BACKGROUNDS: ReadonlySet<string> = new Set([...COLORS, ...IMAGES]);

const nameOf = ({ property }: Painted): string => property.toLowerCase();

const isDeclaration = (painted: Painted): painted is Declaration => painted.value !== null;

const isImportant = ({ value }: Declaration): boolean => withoutImportant(value) !== value;

export const declaresText = (declarations: readonly Declaration[]): boolean =>
  declarations.some((declaration) => TEXT_COLORS.has(nameOf(declaration)));

const winnerIndex = (declarations: readonly Declaration[], names: ReadonlySet<string>): number => {
  const indexes = declarations.flatMap((item, index) => (names.has(nameOf(item)) ? [index] : []));
  const important = indexes.filter((index) => {
    const item = declarations[index];
    return item !== undefined && isImportant(item);
  });
  return important.at(-1) ?? indexes.at(-1) ?? -1;
};

const isImaged = (declarations: readonly Declaration[]): boolean =>
  hasImage(declarations[winnerIndex(declarations, IMAGES)]?.value ?? '');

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

const lineOf = (declaration: Declaration, surface: Rgba): Painted =>
  LINE_PROPERTY.test(nameOf(declaration))
    ? { ...declaration, value: darkLineValue(declaration.value, surface) }
    : declaration;

const surfaceOf = (
  declarations: readonly Declaration[],
  painted: readonly Declaration[],
): BlockSurface => {
  const index = winnerIndex(painted, COLORS);
  if (index < 0) {
    return undefined;
  }
  const after = painted[index]?.value ?? '';
  const color = solidColorIn(after);
  if (color === null) {
    return 'clear';
  }
  return after === declarations[index]?.value ? 'own' : color;
};

const textOf = (declaration: Declaration, backdrop: Backdrop): Painted =>
  TEXT_COLORS.has(nameOf(declaration))
    ? { ...declaration, value: darkTextValue(declaration.value, backdrop) }
    : declaration;

export const ownSurface = (
  surface: BlockSurface,
  attribute: Backdrop | undefined,
): Backdrop | undefined => {
  if (surface === 'clear') {
    return undefined;
  }
  return surface ?? attribute;
};

const paintedBlock = (
  declarations: readonly Declaration[],
  context: BlockContext,
  paired: boolean,
): { readonly painted: Painted[]; readonly surface: BlockSurface } | null => {
  if (!isImaged(declarations)) {
    const painted = declarations.map((item) => paintOf(item, context.surface, paired));
    const solid = painted.filter(isDeclaration);
    return solid.length < painted.length
      ? null
      : { painted, surface: surfaceOf(declarations, solid) };
  }
  if (!paired || !context.imagesAllowed) {
    return null;
  }
  return { painted: declarations.map((item) => lineOf(item, context.surface)), surface: 'own' };
};

export const darkDeclarations = (text: string, context: BlockContext): DarkBlock | null => {
  const declarations = parseDeclarations(text);
  const paired = context.textElsewhere || (declarations !== null && declaresText(declarations));
  const block = declarations === null ? null : paintedBlock(declarations, context, paired);
  if (declarations === null || block === null) {
    return null;
  }
  const backdrop = ownSurface(block.surface, context.attribute) ?? context.inherited;
  const results = block.painted.map((item) =>
    isDeclaration(item) ? textOf(item, backdrop) : item,
  );
  const done = results.filter(isDeclaration);
  const same = done.every((item, index) => item.value === declarations[index]?.value);
  if (done.length < results.length) {
    return null;
  }
  return { text: same ? text : serializeDeclarations(done), surface: block.surface };
};
