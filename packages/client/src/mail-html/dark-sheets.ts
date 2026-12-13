import type { Rgba } from './css-color';
import type { CssRule } from './css-rules';
import { type CssEdit, spliceSheet } from './css-splice';
import { parseDeclarations } from './css-text';
import { darkDeclarations } from './dark-declarations';
import { isSafeDarkRule } from './dark-rule-policy';
import { sheetEdits, sheetRules } from './sheet-rules';

const darkRule = (rule: CssRule, surface: Rgba, recolored: string[]): readonly CssEdit[] | null => {
  if (rule.dark && isSafeDarkRule(rule.body)) {
    return [];
  }
  const declarations = parseDeclarations(rule.body);
  const context = { surface, inherited: surface, attribute: undefined, paired: false };
  const block = declarations === null ? null : darkDeclarations(declarations, context);
  if (block?.textChanged === true) {
    recolored.push(rule.selector);
  }
  return block?.edits ?? null;
};

export const darkSheets = (document: Document, surface: Rgba): string[] | null => {
  const recolored: string[] = [];
  const darkened = [...document.querySelectorAll('style')].every((style) => {
    const rules = sheetRules(style);
    const edits =
      rules === null ? null : sheetEdits(rules, (rule) => darkRule(rule, surface, recolored));
    return edits !== null && spliceSheet(style, edits);
  });
  return darkened ? recolored : null;
};
