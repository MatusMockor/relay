import { domainToASCII as nodeDomainToASCII } from 'node:url';
import { isDeepStrictEqual as nodeIsDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import url from '../../src/shims/url';
import util, { format, isDeepStrictEqual } from '../../src/shims/util';

const CASES: [string, unknown, unknown][] = [
  ['same primitives', 1, 1],
  ['number and string', 1, '1'],
  ['NaN', Number.NaN, Number.NaN],
  ['signed zeros', 0, -0],
  ['nested objects', { a: [1, { b: 'c' }] }, { a: [1, { b: 'c' }] }],
  ['different nested values', { a: [1, { b: 'c' }] }, { a: [1, { b: 'd' }] }],
  ['missing key', { a: 1, b: undefined }, { a: 1 }],
  ['different prototypes', [], {}],
  ['dates', new Date(5), new Date(5)],
  ['different dates', new Date(5), new Date(6)],
  ['maps', new Map([['a', { b: 1 }]]), new Map([['a', { b: 1 }]])],
  ['different maps', new Map([['a', 1]]), new Map([['a', 2]])],
  ['sets', new Set([1, 2]), new Set([2, 1])],
  ['different sets', new Set([1, 2]), new Set([1, 3])],
  ['typed arrays', new Uint8Array([1, 2]), new Uint8Array([1, 2])],
  ['different typed arrays', new Uint8Array([1, 2]), new Uint8Array([1, 3])],
  ['regular expressions', /a/g, /a/g],
  ['different flags', /a/g, /a/i],
  ['null and object', null, {}],
];

describe('util shim', () => {
  it.each(CASES)('compares %s like node:util', (_name, left, right) => {
    expect(isDeepStrictEqual(left, right)).toBe(nodeIsDeepStrictEqual(left, right));
  });

  it('exposes the util package helpers', () => {
    expect(format('%s=%d', 'a', 1)).toBe('a=1');
    expect(util.isDeepStrictEqual).toBe(isDeepStrictEqual);
  });
});

describe('url shim', () => {
  it('converts IDN domains with punycode', () => {
    expect(url.domainToASCII('bücher.example')).toBe('xn--bcher-kva.example');
    expect(url.domainToASCII('Bücher.Example')).toBe(nodeDomainToASCII('Bücher.Example'));
    expect(url.domainToUnicode('xn--bcher-kva.example')).toBe('bücher.example');
  });

  it('parses legacy URLs for nodemailer', () => {
    const parsed = url.parse('smtp://user:secret@Mail.Example.com:587/path?a=1#top', true);

    expect(parsed).toMatchObject({
      protocol: 'smtp:',
      auth: 'user:secret',
      hostname: 'mail.example.com',
      port: '587',
      pathname: '/path',
      query: { a: '1' },
      hash: '#top',
    });
  });

  it('turns file URLs into paths', () => {
    expect(url.fileURLToPath('file:///var/mobile/a%20b.sqlite')).toBe('/var/mobile/a b.sqlite');
    expect(url.fileURLToPath('file://localhost/tmp/a.txt')).toBe('/tmp/a.txt');
    expect(url.fileURLToPath('file:///tmp/a.txt?x=1#y')).toBe('/tmp/a.txt');
    expect(() => url.fileURLToPath('https://example.com/a')).toThrow(TypeError);
    expect(() => url.fileURLToPath('file://server/share/a')).toThrow(TypeError);
    expect(() => url.fileURLToPath('file:///a%2Fb')).toThrow(TypeError);
  });

  it('exposes the URL globals', () => {
    expect(url.URL).toBe(globalThis.URL);
    expect(url.URLSearchParams).toBe(globalThis.URLSearchParams);
  });
});
