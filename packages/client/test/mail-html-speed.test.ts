import {
  buildMailDocument,
  classifyMail,
  hasRemoteImages,
  MAIL_PAPER,
  mailLook,
  parseSrcset,
} from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';

const LENGTH = 200_000;
const PICTURE_ITEMS = 4_000;
const LIMIT_MS = 4_000;

const blockedDocument = (html: string): string =>
  buildMailDocument(html, { allowRemote: false, look: mailLook(html, MAIL_PAPER) });

const durationOf = (work: () => unknown): number => {
  const start = performance.now();
  work();
  return performance.now() - start;
};

describe('mail HTML speed', () => {
  it.each([
    ['spaces', `url(${' '.repeat(LENGTH)}`],
    ['spaces around a quote', `url(${' '.repeat(LENGTH)}"${' '.repeat(LENGTH)}`],
  ])('checks CSS with a long run of %s in linear time', (_name, css) => {
    expect(durationOf(() => hasRemoteImages(`<style>${css}</style>`))).toBeLessThan(LIMIT_MS);
  });

  it.each([
    ['comments', '/*'.repeat(LENGTH)],
    ['braces', '{'.repeat(LENGTH)],
    ['declarations', `p{color:${' '.repeat(LENGTH)}!${' '.repeat(LENGTH)}`],
    ['parentheses', `p{background:${'('.repeat(LENGTH)}`],
    ['quotes and comments', `p{content:${'"/*'.repeat(LENGTH)}}`],
    ['escaped quotes', `p{content:"${'\\"/*'.repeat(LENGTH)}"}`],
    ['open comments in a string', `p{content:'${'/*'.repeat(LENGTH)}'}`],
  ])('classifies a style with a long run of %s in linear time', (_name, css) => {
    expect(
      durationOf(() => classifyMail(`<style>${css}</style><p style="${css}">A</p>`, 'dark')),
    ).toBeLessThan(LIMIT_MS);
  });

  it('parses a candidate with a long run of commas in linear time', () => {
    const srcset = `a${','.repeat(LENGTH)}x,`;

    expect(durationOf(() => parseSrcset(srcset))).toBeLessThan(LIMIT_MS);
  });

  it('blocks many images that share many picture sources in linear time', () => {
    const sources = '<source srcset="cid:x 0x">'.repeat(PICTURE_ITEMS);
    const images = '<img src="https://example.invalid/x">'.repeat(PICTURE_ITEMS);
    const html = `<picture>${sources}${images}</picture>`;

    expect(durationOf(() => blockedDocument(html))).toBeLessThan(LIMIT_MS);
  });

  it('ignores sources that are not direct children of the picture', () => {
    const image = '<img src="https://example.invalid/x">';
    const html = `<picture><span><source srcset="cid:logo"></span>${image}</picture>`;
    const page = new DOMParser().parseFromString(blockedDocument(html), 'text/html');

    expect(page.querySelector('img')?.getAttribute('data-relay-blocked')).toBe('hidden');
  });

  it('decides about the sources of each picture separately', () => {
    const image = '<img src="https://example.invalid/x">';
    const html = [
      `<picture id="local"><source srcset="cid:logo">${image}${image}</picture>`,
      `<picture id="remote"><source srcset="https://example.invalid/y">${image}</picture>`,
    ].join('');
    const page = new DOMParser().parseFromString(blockedDocument(html), 'text/html');
    const marksIn = (id: string) =>
      [...page.querySelectorAll(`#${id} img`)].map((item) =>
        item.getAttribute('data-relay-blocked'),
      );

    expect(marksIn('local')).toEqual(['', '']);
    expect(marksIn('remote')).toEqual(['hidden']);
  });

  it('drops only the commas at the end of a candidate', () => {
    expect(parseSrcset('a,,b,,, c 2x')).toEqual([
      { url: 'a,,b', descriptor: '' },
      { url: 'c', descriptor: '2x' },
    ]);
  });

  it.each([
    'url(https://a.sk/x.png)',
    'url( "https://a.sk/x.png" )',
    "url(  '  http://a.sk/x.png')",
    'URL("//a.sk/x.png")',
    'url(   //a.sk/x.png)',
  ])('still finds the remote image in %s', (css) => {
    expect(hasRemoteImages(`<style>p{background:${css}}</style>`)).toBe(true);
  });

  it.each(['url(data:image/png;base64,AA)', 'url("cid:logo")', 'url(#shape)'])(
    'still treats %s as local',
    (css) => {
      expect(hasRemoteImages(`<style>p{background:${css}}</style>`)).toBe(false);
    },
  );
});
