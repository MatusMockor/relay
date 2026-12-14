import type { Rgba } from './css-color';
import type { CssRule } from './css-rules';
import { type CssEdit, spliceSheet } from './css-splice';
import { parseDeclarations } from './css-text';
import { darkDeclarations } from './dark-declarations';
import { sheetSurface } from './dark-colors';
import { sheetEdits, sheetRules } from './sheet-rules';

const exactSelector = (rule: CssRule, source: string): string | null =>
  source.slice(rule.head, rule.start - 1) === rule.selector ? rule.selector : null;

const darkRule = (
  rule: CssRule,
  surface: Rgba,
  recolored: (string | null)[],
  source: string,
): readonly CssEdit[] | null => {
  const declarations = parseDeclarations(rule.body);
  const context = {
    panel: surface,
    surfaces: sheetSurface(surface),
    inherited: surface,
    attribute: undefined,
  };
  const block = declarations === null ? null : darkDeclarations(declarations, context);
  if (block !== null && block.edits.length > 0) {
    recolored.push(exactSelector(rule, source));
  }
  return block?.edits ?? null;
};

export const darkSheets = (document: Document, surface: Rgba): (string | null)[] | null => {
  const recolored: (string | null)[] = [];
  const darkened = [...document.querySelectorAll('style')].every((style) => {
    const rules = sheetRules(style);
    const edits =
      rules === null
        ? null
        : sheetEdits(rules, (rule) => darkRule(rule, surface, recolored, style.textContent));
    return edits !== null && spliceSheet(style, edits);
  });
  return darkened ? recolored : null;
};
