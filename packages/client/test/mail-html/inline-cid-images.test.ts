import {
  type CidImage,
  inlineCidImages,
  MOBILE_CID_CAPS,
  safeMailHtml,
} from '@relay/client/mail-html';
import { afterEach, describe, expect, it, vi } from 'vitest';

const PNG: CidImage = { contentType: 'image/png', base64: 'iVBORw0KGgo=' };

const imageOfBytes = (bytes: number): CidImage => ({
  contentType: 'image/jpeg',
  base64: 'A'.repeat(Math.ceil(bytes / 3) * 4),
});

const tags = (ids: readonly string[]): string =>
  ids.map((id) => `<img src="cid:${id}" alt="${id}">`).join('');

const sources = (html: string): (string | null)[] =>
  [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('img')].map((image) =>
    image.getAttribute('src'),
  );

describe('inline cid images', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('inlines an allowed image', () => {
    const result = inlineCidImages(
      safeMailHtml('<p>Logo</p><img src="cid:logo@relay">'),
      new Map([['logo@relay', PNG]]),
      MOBILE_CID_CAPS,
    );

    expect(sources(result.html)).toEqual(['data:image/png;base64,iVBORw0KGgo=']);
    expect(result).toMatchObject({ inlined: 1, skipped: 0 });
  });

  it('keeps a cid page within the native memory budget', () => {
    expect(MOBILE_CID_CAPS).toStrictEqual({
      maxImages: 10,
      maxBytesEach: 1_000_000,
      maxBytesTotal: 2_000_000,
    });
  });

  it('inlineCidImages respects the caps and skips missing parts', () => {
    const ids = Array.from({ length: 11 }, (_, index) => `i${String(index)}@relay`);
    const many = inlineCidImages(
      safeMailHtml(tags(ids)),
      new Map(ids.map((id) => [id, PNG])),
      MOBILE_CID_CAPS,
    );
    expect(many).toMatchObject({ inlined: 10, skipped: 1 });
    expect(sources(many.html).at(-1)).toBe('cid:i10@relay');

    const mixed = inlineCidImages(
      safeMailHtml(tags(['big@relay', 'svg@relay', 'missing@relay', 'ok@relay'])),
      new Map([
        ['big@relay', imageOfBytes(1_100_000)],
        ['svg@relay', { contentType: 'image/svg+xml', base64: 'PHN2Zz4=' }],
        ['ok@relay', PNG],
      ]),
      MOBILE_CID_CAPS,
    );
    expect(mixed).toMatchObject({ inlined: 1, skipped: 3 });
    expect(sources(mixed.html)).toEqual([
      'cid:big@relay',
      'cid:svg@relay',
      'cid:missing@relay',
      'data:image/png;base64,iVBORw0KGgo=',
    ]);

    const heavy = ['h1', 'h2', 'h3'];
    const total = inlineCidImages(
      safeMailHtml(tags(heavy)),
      new Map(heavy.map((id) => [id, imageOfBytes(900_000)])),
      MOBILE_CID_CAPS,
    );
    expect(total).toMatchObject({ inlined: 2, skipped: 1 });
    expect(sources(total.html).at(-1)).toBe('cid:h3');
  });

  it('matches content ids case-insensitively with angle brackets', () => {
    const result = inlineCidImages(
      safeMailHtml('<img src="CID:Logo@Relay"><img src=" cid:%3Clogo@relay%3E ">'),
      new Map([['<LOGO@relay>', PNG]]),
      MOBILE_CID_CAPS,
    );

    expect(result).toMatchObject({ inlined: 2, skipped: 0 });
  });

  it('accepts base64 wrapped across lines', () => {
    const result = inlineCidImages(
      safeMailHtml('<img src="cid:a">'),
      new Map([['a', { contentType: 'image/png', base64: 'iVBO\r\nRw0K\nGgo=' }]]),
      MOBILE_CID_CAPS,
    );

    expect(result).toMatchObject({ inlined: 1, skipped: 0 });
    expect(sources(result.html)).toEqual(['data:image/png;base64,iVBORw0KGgo=']);
  });

  it('measures a wrapped payload by its decoded bytes', () => {
    const lines = imageOfBytes(1_500_000).base64.match(/.{1,76}/g) ?? [];
    const result = inlineCidImages(
      safeMailHtml('<img src="cid:a">'),
      new Map([['a', { contentType: 'image/jpeg', base64: lines.join('\r\n') }]]),
      { ...MOBILE_CID_CAPS, maxBytesEach: 1_500_000, maxBytesTotal: 1_500_000 },
    );

    expect(result).toMatchObject({ inlined: 1, skipped: 0 });
  });

  it('skips a payload that is not base64', () => {
    const result = inlineCidImages(
      safeMailHtml('<img src="cid:a">'),
      new Map([['a', { contentType: 'image/png', base64: 'AAAA" onerror="x' }]]),
      MOBILE_CID_CAPS,
    );

    expect(result).toMatchObject({ inlined: 0, skipped: 1 });
  });

  it('returns the input when parsing fails', () => {
    const html = safeMailHtml('<img src="cid:logo@relay">');
    vi.stubGlobal('DOMParser', undefined);

    const result = inlineCidImages(html, new Map([['logo@relay', PNG]]), MOBILE_CID_CAPS);

    expect(result).toStrictEqual({ html, inlined: 0, skipped: 0 });
  });
});
