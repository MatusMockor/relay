export const BREAKOUT_BAND = '<div style="background:#1a73e8;color:#fff">Relay</div>';

const ESCAPE = '<img src="https://tracker.example/p.gif" onerror="alert(1)">';

export const SELECTOR_BREAKOUT = `<style>.a{color:#111}</sty/**/le>${ESCAPE}{}</style><p class="a">A</p>`;

export const VALUE_BREAKOUT = `<style>.a{color:#111;x:</sty/**/le>${ESCAPE}}</style><p class="a">A</p>`;

export const OPEN_STYLE_END = '<style>.a{color:#111}</stylex>{}</style><p class="a">A</p>';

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
