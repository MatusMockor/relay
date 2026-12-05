import { hasRemoteImages, safeMailHtml } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { hostileImageSetMail, REMOTE_CHECK_BUDGET_MS } from '../support/hostile-css';
import { REMOTE_IMAGE_MAILS } from '../support/remote-image-mails';

const LOCAL: readonly (readonly [string, string])[] = [
  [
    'an SVG image with inline data',
    '<svg width="10" height="10"><image href="data:image/png;base64,AA" width="10" height="10"></image></svg>',
  ],
  [
    'an image-set with inline data',
    '<div style="background-image:image-set(&quot;data:image/png;base64,AA&quot; 1x)">x</div>',
  ],
  ['text that mentions image-set', '<p>image-set("https://cdn.example.org/a.png" 1x)</p>'],
];

describe('remote image detection', () => {
  it.each(REMOTE_IMAGE_MAILS)(
    'offers remote images for %s kept by the sanitizer',
    (_name, html) => {
      const safe = safeMailHtml(html);

      expect(safe).toContain('cdn.example.org');
      expect(hasRemoteImages(safe)).toBe(true);
    },
  );

  it('checks a megabyte of unfinished image-set calls in linear time', () => {
    const html = hostileImageSetMail();
    expect(html.length).toBeGreaterThan(1_000_000);
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    expect(parsed.querySelectorAll('[style]')).toHaveLength(1);

    const started = performance.now();
    const remote = hasRemoteImages(html);
    const elapsed = performance.now() - started;

    expect(remote).toBe(false);
    expect(elapsed).toBeLessThan(REMOTE_CHECK_BUDGET_MS);
  });

  it.each(LOCAL)('does not offer remote images for %s', (_name, html) => {
    expect(hasRemoteImages(safeMailHtml(html))).toBe(false);
  });
});
