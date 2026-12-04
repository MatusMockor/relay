import {
  cidMediaType,
  inlineCidImages,
  MOBILE_CID_CAPS,
  referencedCids,
  type SafeMailHtml,
  safeMailHtml,
} from '@relay/client/mail-html';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('referenced cid images', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('collects normalized cid keys of img sources only', () => {
    const html = safeMailHtml(
      [
        '<img src="cid:Logo@Relay" alt="a">',
        '<img src=" CID:%3Cphoto@relay%3E" alt="b">',
        '<img src="cid:logo@relay" alt="c">',
        '<img src="https://tracker.example/p.gif" alt="d">',
        '<a href="cid:link@relay">odkaz</a>',
      ].join(''),
    );

    expect([...referencedCids(html)].sort()).toEqual(['logo@relay', 'photo@relay']);
  });

  it('returns an empty set instead of throwing without a DOM', () => {
    vi.stubGlobal('DOMParser', undefined);

    expect(referencedCids('<img src="cid:a@relay">' as SafeMailHtml).size).toBe(0);
  });

  it('reads the media type without parameters', () => {
    expect(cidMediaType(' IMAGE/PNG; name="logo.png"')).toBe('image/png');
    expect(cidMediaType('image/jpeg')).toBe('image/jpeg');
  });

  it('inlines an image whose content type carries parameters', () => {
    const html = safeMailHtml('<p>Logo</p><img src="cid:logo@relay" alt="logo">');

    const result = inlineCidImages(
      html,
      new Map([
        ['logo@relay', { contentType: 'image/png; name=logo.png', base64: 'iVBORw0KGgo=' }],
      ]),
      MOBILE_CID_CAPS,
    );

    expect(result).toMatchObject({ inlined: 1, skipped: 0 });
    expect(result.html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
  });
});
