import { describe, expect, it } from 'vitest';
import { textParts } from '../src/thread/text-links';

const linksIn = (text: string): string[] =>
  textParts(text).flatMap(({ text: part, link }) => (link ? [part] : []));

describe('links in plain text', () => {
  it.each([
    ['Pozri https://relay.sk/a.', ['https://relay.sk/a']],
    ['(https://relay.sk/a)', ['https://relay.sk/a']],
    ['(pozri https://relay.sk/a).', ['https://relay.sk/a']],
    ['https://relay.sk/Java_(ostrov)', ['https://relay.sk/Java_(ostrov)']],
    ['(https://relay.sk/Java_(ostrov)),', ['https://relay.sk/Java_(ostrov)']],
    ['„https://relay.sk/a“', ['https://relay.sk/a']],
    ['"https://relay.sk/a"!', ['https://relay.sk/a']],
    ['<https://relay.sk/a?b=1&c=2#d>', ['https://relay.sk/a?b=1&c=2#d']],
    ['[https://relay.sk/a]; HTTP://relay.sk…', ['https://relay.sk/a', 'HTTP://relay.sk']],
    ['https://relay.sk/a, https://relay.sk/b', ['https://relay.sk/a', 'https://relay.sk/b']],
    ['https://relay.sk/a/', ['https://relay.sk/a/']],
  ])('finds the links in %j', (text, links) => {
    expect(linksIn(text)).toEqual(links);
  });

  it.each([
    'javascript:alert(1)',
    'tel:112',
    'mailto:jana@firma.sk',
    'ftp://relay.sk/a',
    'relay://inbox',
    'www.relay.sk',
    '//relay.sk/a',
    'xhttps://relay.sk',
    'https://',
    'https://...',
    'http://[',
    'data:text/html,x',
    '',
  ])('keeps %j as text', (text) => {
    expect(linksIn(text)).toEqual([]);
  });

  it('never changes the text', () => {
    const text = 'Pred (https://relay.sk/a). Medzi  http://relay.sk/b! Po https://';
    expect(
      textParts(text)
        .map((part) => part.text)
        .join(''),
    ).toBe(text);
  });

  it('handles a long run of closing brackets quickly', () => {
    const brackets = ')'.repeat(200_000);
    const startedAt = performance.now();
    expect(linksIn(`https://relay.sk/${brackets}`)).toEqual(['https://relay.sk/']);
    expect(performance.now() - startedAt).toBeLessThan(1_000);
  });
});
