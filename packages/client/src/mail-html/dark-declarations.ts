import { LINE_PROPERTY, withoutImportant } from './color-policy';
import { parseCssColor, type Rgba } from './css-color';
import { allEdits } from './css-edits';
import type { CssEdit } from './css-splice';
import type { Declaration } from './css-text';
import type { Backdrop, SurfaceMap } from './dark-colors';
import { darkBackgroundEdits, darkLineEdits, darkTextEdits, solidColorIn } from './dark-values';

export type BlockSurface = Backdrop | 'clear' | undefined;

export interface DarkBlock {
  readonly edits: readonly CssEdit[];
  readonly surface: BlockSurface;
}

export interface BlockContext {
  readonly panel: Rgba;
  readonly surfaces: SurfaceMap;
  readonly inherited: Backdrop;
  readonly attribute: Backdrop | undefined;
}

const TEXT_COLORS: ReadonlySet<string> = new Set(['color', '-webkit-text-fill-color']);
const COLORS: ReadonlySet<string> = new Set(['background', 'background-color']);
const BACKGROUNDS: ReadonlySet<string> = new Set([...COLORS, 'background-image']);

const isImportant = ({ value }: Declaration): boolean => withoutImportant(value) !== value;

const isText = ({ property }: Declaration): boolean => TEXT_COLORS.has(property);

const isExplicitText = (declaration: Declaration): boolean =>
  isText(declaration) && parseCssColor(withoutImportant(declaration.value)) !== null;

export const declaresText = (declarations: readonly Declaration[]): boolean =>
  declarations.some(isExplicitText);

const inheritsTextOnSurface = (
  declarations: readonly Declaration[],
  surface: Backdrop | undefined,
): boolean =>
  surface !== undefined &&
  declarations.some((declaration) => isText(declaration) && !isExplicitText(declaration));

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
  const mapped = context.surfaces(color) ?? color;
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
    return darkBackgroundEdits(declaration, context.surfaces);
  }
  return LINE_PROPERTY.test(declaration.property) ? darkLineEdits(declaration, context.panel) : [];
};

export const darkDeclarations = (
  declarations: readonly Declaration[],
  context: BlockContext,
): DarkBlock | null => {
  const surface = surfaceOf(declarations, context);
  const own = ownSurface(surface, context.attribute);
  if (inheritsTextOnSurface(declarations, own)) {
    return null;
  }
  const backdrop = own ?? context.inherited;
  const paint = allEdits(declarations.map((declaration) => paintEdits(declaration, context)));
  const text = allEdits(
    declarations.map((declaration) =>
      isText(declaration) ? darkTextEdits(declaration, backdrop) : [],
    ),
  );
  if (paint === null || text === null) {
    return null;
  }
  return { edits: [...paint, ...text], surface };
};
