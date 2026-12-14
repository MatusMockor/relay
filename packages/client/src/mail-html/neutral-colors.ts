import { isBlankBackground, isLinkSelector, MUTED_COLOR, textColorVerdict } from './color-policy';
import type { CssRule } from './css-rules';
import { type CssEdit, spliceSheet, spliceStyle } from './css-splice';
import { isSafeDarkRule } from './dark-rule-policy';
import { intactHtml } from './intact-html';
import { neutralEdits } from './neutral-declarations';
import { sheetEdits, sheetRules } from './sheet-rules';

const COLORED = '[style], [bgcolor], [background], font[color], body[text]';
const MUTED_STYLE = `color:${MUTED_COLOR};`;
const TEXT_ATTRIBUTES: Readonly<Record<string, string>> = { body: 'text', font: 'color' };

const neutralRuleEdits = (rule: CssRule): readonly CssEdit[] | null => {
  if (!rule.dark) {
    return neutralEdits(rule.body, isLinkSelector(rule.selector));
  }
  return isSafeDarkRule(rule.body) ? [] : null;
};

const neutralizeSheet = (style: Element): boolean => {
  const rules = sheetRules(style);
  const edits = rules === null ? null : sheetEdits(rules, neutralRuleEdits);
  return edits !== null && spliceSheet(style, edits);
};

const neutralizeStyle = (element: Element, link: boolean): boolean => {
  const edits = neutralEdits(element.getAttribute('style') ?? '', link);
  return edits !== null && spliceStyle(element, edits);
};

const neutralizeTextAttribute = (element: Element, link: boolean): boolean => {
  const name = TEXT_ATTRIBUTES[element.localName];
  const value = name === undefined ? null : element.getAttribute(name);
  if (name === undefined || value === null) {
    return true;
  }
  const verdict = link ? 'drop' : textColorVerdict(value);
  if (verdict === 'foreign' || verdict === 'keep') {
    return verdict === 'keep';
  }
  element.removeAttribute(name);
  return verdict !== 'muted' || spliceStyle(element, [{ start: 0, end: 0, text: MUTED_STYLE }]);
};

const neutralizeBackground = (element: Element): boolean => {
  if ((element.getAttribute('background') ?? '').trim() !== '') {
    return false;
  }
  const color = element.getAttribute('bgcolor');
  if (color === null) {
    return true;
  }
  if (!isBlankBackground(color)) {
    return false;
  }
  element.removeAttribute('bgcolor');
  return true;
};

const neutralizeElement = (element: Element): boolean => {
  const link = element.closest('a') !== null;
  return (
    neutralizeStyle(element, link) &&
    neutralizeBackground(element) &&
    neutralizeTextAttribute(element, link)
  );
};

export const neutralizeColors = (document: Document): boolean =>
  document.querySelector('svg') === null &&
  [...document.querySelectorAll('style')].every(neutralizeSheet) &&
  [...document.querySelectorAll(COLORED)].every(neutralizeElement);

export const withNeutralColors = (html: string): string | null => {
  const document = new DOMParser().parseFromString(html, 'text/html');
  return neutralizeColors(document) ? intactHtml(document) : null;
};
