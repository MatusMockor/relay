import { hasRemoteImages, safeMailHtml } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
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

  it.each(LOCAL)('does not offer remote images for %s', (_name, html) => {
    expect(hasRemoteImages(safeMailHtml(html))).toBe(false);
  });
});
