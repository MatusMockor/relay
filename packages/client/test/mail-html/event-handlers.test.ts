import { safeMailHtml } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';

const parse = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');

const attributeNames = (document: Document): string[] =>
  [document.body, ...document.body.querySelectorAll('*')].flatMap((element) =>
    [...element.attributes].map(({ name }) => name),
  );

describe('event handler attributes', () => {
  it('strips event handler attributes', () => {
    const document = parse(
      safeMailHtml(
        '<img src="x" onerror="a()"><a href="https://a.example" OnClick="b()">x</a><svg onload="c()"></svg>',
      ),
    );

    expect(attributeNames(document).filter((name) => /^on/i.test(name))).toEqual([]);
    expect(document.querySelector('img')?.getAttribute('src')).toBe('x');
    expect(document.querySelector('a')?.getAttribute('href')).toBe('https://a.example/');
    expect(document.querySelector('svg')).not.toBeNull();
  });

  it('strips a handler on the body', () => {
    const document = parse(safeMailHtml('<body onload="a()" onpageshow="b()"><p>Ahoj</p></body>'));

    expect(attributeNames(document)).toEqual([]);
    expect(document.body.textContent).toBe('Ahoj');
  });
});
