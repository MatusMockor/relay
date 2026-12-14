import { type CssRule, cssRules } from './css-rules';
import { maskCss } from './css-mask';
import { type CssEdit, shiftedEdits } from './css-splice';

export type RuleEdits = (rule: CssRule) => readonly CssEdit[] | null;

export const sheetRules = (sheet: Element): CssRule[] | null => {
  const masked = maskCss(sheet.textContent);
  return masked === null || masked.includes('\\') ? null : cssRules(masked);
};

export const sheetEdits = (rules: readonly CssRule[], edit: RuleEdits): CssEdit[] | null => {
  const edits = rules.map((rule) => {
    const own = edit(rule);
    return own === null ? null : shiftedEdits(own, rule.start);
  });
  return edits.some((list) => list === null) ? null : edits.flatMap((list) => list ?? []);
};
