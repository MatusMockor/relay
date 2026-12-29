// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { textAround } from '../src/features/quote-selection/text-around';

const around = (html: string) => {
  document.body.innerHTML = `<article>${html}</article>`;
  const root = document.querySelector('article') ?? document.body;
  const range = document.createRange();
  range.selectNodeContents(root.querySelector('mark') ?? root);
  return textAround(root, range);
};

describe('text around the marked text', () => {
  afterEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
  });

  it('keeps the shown text on both sides', () => {
    expect(around('<p>Dobrý deň, <mark>cena</mark> platí <b>dlho</b>.</p>')).toEqual({
      before: 'Dobrý deň, ',
      after: ' platí dlho.',
    });
  });

  it.each([
    ['display:none', '<span style="display:none">skryté</span>'],
    ['display:none on an ancestor', '<div style="display:none"><p><b>skryté</b></p></div>'],
    ['visibility:hidden', '<span style="visibility:hidden">skryté</span>'],
    ['visibility:hidden on an ancestor', '<p style="visibility:hidden"><b>skryté</b></p>'],
    ['the hidden attribute', '<span hidden>skryté</span>'],
    ['opacity:0', '<span style="opacity:0"><b>skryté</b></span>'],
    ['a zero font size', '<span style="font-size:0">skryté</span>'],
    ['a style sheet', '<style>.pre { display: none }</style><span class="pre">skryté</span>'],
    ['a script', '<script type="text/plain">skryté</script>'],
  ])('leaves out text hidden by %s', (_name, hidden) => {
    expect(around(`<p>pred </p>${hidden}<mark>cena</mark>${hidden}<p> za</p>`)).toEqual({
      before: 'pred ',
      after: ' za',
    });
  });

  it('keeps text shown again inside an invisible parent', () => {
    const html =
      '<p style="visibility:hidden">skryté <b style="visibility:visible">vidno</b></p><mark>cena</mark>';
    expect(around(html).before).toBe('vidno');
  });
});
