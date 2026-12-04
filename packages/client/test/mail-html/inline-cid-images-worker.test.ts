// @vitest-environment node
import { installMailDom } from '@relay/client/mail-dom';
import { inlineCidImages, MOBILE_CID_CAPS, safeMailHtml } from '@relay/client/mail-html';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { dangerIn, NO_DANGER } from '../support/mail-danger';

const PNG = { contentType: 'image/png', base64: 'iVBORw0KGgo=' };

describe('inline cid images under the worker DOM', () => {
  beforeAll(() => {
    vi.stubGlobal('DOMParser', undefined);
    installMailDom(globalThis);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('inlines allowed images within the caps and keeps the rest as cid', () => {
    const ids = Array.from({ length: 11 }, (_, index) => `i${String(index)}@relay`);
    const html = safeMailHtml(
      `<p>Ahoj</p>${ids.map((id) => `<img src="cid:${id}" alt="${id}">`).join('')}`,
    );

    const result = inlineCidImages(
      html,
      new Map([
        ...ids.map((id) => [id, PNG] as const),
        ['i0@relay', { contentType: 'image/svg+xml', base64: 'PHN2Zz4=' }] as const,
      ]),
      MOBILE_CID_CAPS,
    );

    expect(result).toMatchObject({ inlined: 10, skipped: 1 });
    expect(result.html).toContain('src="cid:i0@relay"');
    expect(result.html.match(/data:image\/png;base64,iVBORw0KGgo=/g)).toHaveLength(10);
    expect(dangerIn(result.html)).toStrictEqual(NO_DANGER);
  });
});
