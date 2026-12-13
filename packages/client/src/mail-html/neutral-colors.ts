import { isBlankBackground, isLinkSelector, MUTED_COLOR, textColorVerdict } from './color-policy';
import { type CssRule, cssRules } from './css-rules';
import { commentFreeCss } from './css-source';
import { isSafeDarkRule } from './dark-rule-policy';
import { intactHtml } from './intact-html';
import { neutralizeDeclarations } from './neutral-declarations';
import { rewrittenSheet } from './sheet-text';

const COLORED = '[style], [bgcolor], [background], font[color], body[text]';
const TEXT_ATTRIBUTES: Readonly<Record<string, string>> = { body: 'text', font: 'color' };

const neutralRuleBody = (rule: CssRule): string | null => {
  if (!rule.dark) {
    return neutralizeDeclarations(rule.body, isLinkSelector(rule.selector));
  }
  return isSafeDarkRule(rule.body) ? rule.body : null;
};

const neutralizeSheet = (style: Element): boolean => {
  const source = style.textContent;
  const stripped = commentFreeCss(source);
  const rules = cssRules(stripped.css);
  if (rules === null) {
    return false;
  }
  const bodies = rules.map(neutralRuleBody);
  const neutral = bodies.filter((body) => body !== null);
  if (neutral.length < bodies.length) {
    return false;
  }
  if (neutral.every((body, index) => body === rules[index]?.body)) {
    return true;
  }
  const sheet = rewrittenSheet(source, stripped, rules, neutral);
  if (sheet !== null) {
    style.textContent = sheet;
  }
  return sheet !== null;
};

const neutralizeStyle = (element: Element, link: boolean): boolean => {
  const style = element.getAttribute('style');
  if (style === null) {
    return true;
  }
  const neutral = neutralizeDeclarations(style, link);
  if (neutral !== null && neutral !== style) {
    element.setAttribute('style', neutral);
  }
  return neutral !== null;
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
  if (verdict === 'muted') {
    element.setAttribute('style', `color:${MUTED_COLOR};${element.getAttribute('style') ?? ''}`);
  }
  return true;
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
