import { LINE_PROPERTY, withoutImportant } from './color-policy';
import type { Rgba } from './css-color';
import { allEdits } from './css-edits';
import type { CssEdit } from './css-splice';
import type { Declaration } from './css-text';
import { type Backdrop, darkSurface } from './dark-colors';
import { darkBackgroundEdits, darkLineEdits, darkTextEdits, solidColorIn } from './dark-values';

export type BlockSurface = Backdrop | 'clear' | undefined;

export interface DarkBlock {
  readonly edits: readonly CssEdit[];
  readonly surface: BlockSurface;
  readonly textChanged: boolean;
}

export interface BlockContext {
  readonly surface: Rgba;
  readonly inherited: Backdrop;
  readonly attribute: Backdrop | undefined;
  readonly paired: boolean;
}

const TEXT_COLORS: ReadonlySet<string> = new Set(['color', '-webkit-text-fill-color']);
const COLORS: ReadonlySet<string> = new Set(['background', 'background-color']);
const BACKGROUNDS: ReadonlySet<string> = new Set([...COLORS, 'background-image']);

const isImportant = ({ value }: Declaration): boolean => withoutImportant(value) !== value;

export const declaresText = (declarations: readonly Declaration[]): boolean =>
  declarations.some(({ property }) => TEXT_COLORS.has(property));

const winnerOf = (declarations: readonly Declaration[]): Declaration | undefined => {
  const colors = declarations.filter(({ property }) => COLORS.has(property));
  return colors.filter(isImportant).at(-1) ?? colors.at(-1);
};

const surfaceOf = (declarations: readonly Declaration[], context: BlockContext): BlockSurface => {
  const winner = winnerOf(declarations);
  if (winner === undefined) {
    return undefined;
  }
  const color = solidColorIn(winner.value);
  if (color === null) {
    return 'clear';
  }
  const mapped = darkSurface(color, context.surface, context.paired);
  return mapped === color ? 'own' : mapped;
};

export const ownSurface = (
  surface: BlockSurface,
  attribute: Backdrop | undefined,
): Backdrop | undefined => {
  if (surface === 'clear') {
    return undefined;
  }
  return surface ?? attribute;
};

const paintEdits = (declaration: Declaration, context: BlockContext): CssEdit[] | null => {
  if (BACKGROUNDS.has(declaration.property)) {
    return darkBackgroundEdits(declaration, context.surface, context.paired);
  }
  return LINE_PROPERTY.test(declaration.property)
    ? darkLineEdits(declaration, context.surface)
    : [];
};

export const darkDeclarations = (
  declarations: readonly Declaration[],
  context: BlockContext,
): DarkBlock | null => {
  const surface = surfaceOf(declarations, context);
  const backdrop = ownSurface(surface, context.attribute) ?? context.inherited;
  const paint = allEdits(declarations.map((declaration) => paintEdits(declaration, context)));
  const text = allEdits(
    declarations.map((declaration) =>
      TEXT_COLORS.has(declaration.property) ? darkTextEdits(declaration, backdrop) : [],
    ),
  );
  if (paint === null || text === null) {
    return null;
  }
  return { edits: [...paint, ...text], surface, textChanged: text.length > 0 };
};
