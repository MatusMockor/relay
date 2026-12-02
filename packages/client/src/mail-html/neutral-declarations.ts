import {
  isBlankBackground,
  MUTED_COLOR,
  textColorVerdict,
  withLineColors,
  withoutImportant,
} from './color-policy';
import { type Declaration, parseDeclarations, serializeDeclarations } from './css-text';

const FOREIGN = Symbol('foreign');

type Neutralized = Declaration | null | typeof FOREIGN;

const TEXT_COLORS: ReadonlySet<string> = new Set(['color', '-webkit-text-fill-color']);
const BACKGROUNDS: ReadonlySet<string> = new Set([
  'background',
  'background-color',
  'background-image',
]);
const LINE =
  /^(?:border|outline)(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?(?:-color)?$/;

const neutralColor = (declaration: Declaration, link: boolean): Neutralized => {
  if (link) {
    return null;
  }
  const verdict = textColorVerdict(declaration.value);
  if (verdict === 'foreign') {
    return FOREIGN;
  }
  if (verdict === 'drop') {
    return null;
  }
  if (verdict === 'keep') {
    return declaration;
  }
  const important = withoutImportant(declaration.value) === declaration.value ? '' : '!important';
  return { property: declaration.property, value: `${MUTED_COLOR}${important}` };
};

const neutralDeclaration = (declaration: Declaration, link: boolean): Neutralized => {
  const property = declaration.property.toLowerCase();
  if (TEXT_COLORS.has(property)) {
    return neutralColor(declaration, link);
  }
  if (BACKGROUNDS.has(property)) {
    return isBlankBackground(declaration.value) ? null : FOREIGN;
  }
  if (!LINE.test(property)) {
    return declaration;
  }
  const value = withLineColors(declaration.value);
  return value === declaration.value ? declaration : { property: declaration.property, value };
};

const isDeclaration = (result: Neutralized): result is Declaration =>
  result !== null && result !== FOREIGN;

export const neutralizeDeclarations = (text: string, link: boolean): string | null => {
  const declarations = parseDeclarations(text);
  if (declarations === null) {
    return null;
  }
  const results = declarations.map((declaration) => neutralDeclaration(declaration, link));
  if (results.includes(FOREIGN)) {
    return null;
  }
  if (results.every((result, index) => result === declarations[index])) {
    return text;
  }
  return serializeDeclarations(results.filter(isDeclaration));
};
