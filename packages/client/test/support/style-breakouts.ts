export const BREAKOUT_BAND = '<div style="background:#1a73e8;color:#fff">Relay</div>';

const ESCAPE = '<img src="https://tracker.example/p.gif" onerror="alert(1)">';

export const SELECTOR_BREAKOUT = `<style>.a{color:#111}</sty/**/le>${ESCAPE}{}</style><p class="a">A</p>`;

export const VALUE_BREAKOUT = `<style>.a{color:#111;x:</sty/**/le>${ESCAPE}}</style><p class="a">A</p>`;

export const OPEN_STYLE_END = '<style>.a{color:#111}</stylex>{}</style><p class="a">A</p>';

const SPLIT_PROPERTIES = 'color:#111;col/**/or:red;-webkit-user-mo/**/dify:read-write';
const SPLIT_URL = 'color:#111;background-image:u/**/rl(https://tracker.example/p.gif)';

const JOINS: readonly (readonly [string, string])[] = [
  ['comments that split property names inline', `<p class="a" style="${SPLIT_PROPERTIES}">A</p>`],
  ['a comment that splits url inline', `<p class="a" style="${SPLIT_URL}">A</p>`],
  [
    'comments that split property names in a sheet',
    `<style>.a{${SPLIT_PROPERTIES}}</style><p class="a">A</p>`,
  ],
  ['a comment that splits url in a sheet', `<style>.a{${SPLIT_URL}}</style><p class="a">A</p>`],
  [
    'comments that split property names next to an inline scheme',
    `<p class="a" style="color-scheme:dark;${SPLIT_PROPERTIES}">A</p>`,
  ],
  [
    'a comment that splits url next to an inline scheme',
    `<p class="a" style="color-scheme:dark;${SPLIT_URL}">A</p>`,
  ],
];

export const COMMENT_JOINS: readonly (readonly [string, string])[] = JOINS.flatMap(
  ([name, html]): (readonly [string, string])[] => [
    [`${name} of plain mail`, html],
    [`${name} of designed mail`, `${BREAKOUT_BAND}${html}`],
  ],
);

export const STYLE_BREAKOUTS: readonly (readonly [string, string])[] = [
  ['a style end joined in a selector of plain mail', SELECTOR_BREAKOUT],
  ['a style end joined in a value of plain mail', VALUE_BREAKOUT],
  ['a style end joined in a selector of designed mail', `${BREAKOUT_BAND}${SELECTOR_BREAKOUT}`],
  ['a style end joined in a value of designed mail', `${BREAKOUT_BAND}${VALUE_BREAKOUT}`],
  [
    'a raw text marker joined in the style attribute of a style element',
    `${BREAKOUT_BAND}<style style="color:#111;--m:>/**/<">.a{color:#111;content:"x" onload="alert(1)"}</style><p class="a">A</p>`,
  ],
];
