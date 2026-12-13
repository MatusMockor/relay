import { describe, expect, it } from 'vitest';
import { splicedCss } from '../../src/mail-html/css-splice';
import { parseDeclarations } from '../../src/mail-html/css-text';

const SOURCE = 'color:#111;border:1px solid #ddd';

describe('spliced css', () => {
  it('replaces only the given spans and keeps every other byte', () => {
    expect(
      splicedCss(SOURCE, [
        { start: 28, end: 32, text: '#333333' },
        { start: 0, end: 10, text: '' },
      ]),
    ).toBe(';border:1px solid #333333');
  });

  it.each([
    ['a declaration', 'red;x:y'],
    ['a url', 'url(https://img.example/p.gif)'],
    ['a short hex', '#333'],
    ['an rgb color with a nested function', 'rgba(var(--a),1,1,1)'],
    ['markup', '#333333</style>'],
  ])('refuses a replacement that is not a strict color: %s', (_name, text) => {
    expect(splicedCss(SOURCE, [{ start: 6, end: 10, text }])).toBeNull();
  });

  it('refuses overlapping or out of range spans', () => {
    expect(
      splicedCss(SOURCE, [
        { start: 6, end: 10, text: '#000000' },
        { start: 8, end: 12, text: '#000000' },
      ]),
    ).toBeNull();
    expect(splicedCss(SOURCE, [{ start: 30, end: 40, text: '#000000' }])).toBeNull();
  });
});

describe('css declarations', () => {
  it('keeps comments inside an unquoted url', () => {
    const declarations = parseDeclarations('background:url(a/*b);color:#111/*c*/');

    expect(declarations?.map(({ property, value }) => [property, value])).toEqual([
      ['background', 'url(    )'],
      ['color', '#111'],
    ]);
  });

  it('refuses an escaped function name', () => {
    expect(parseDeclarations('list-style-image:\\75 rl(a/*b*/c)')).toBeNull();
  });

  it('treats only css whitespace as whitespace around a property name', () => {
    const properties = parseDeclarations(' \t color:#111;\ncolor:#222')?.map(
      ({ property }) => property,
    );

    expect(properties).toEqual([' color', 'color']);
  });
});
