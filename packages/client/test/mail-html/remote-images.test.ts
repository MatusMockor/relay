import { hasNativeRemoteImages, hasRemoteImages, safeMailHtml } from '@relay/client/mail-html';
import { describe, expect, it } from 'vitest';
import { hostileImageSetMail, REMOTE_CHECK_BUDGET_MS } from '../support/hostile-css';
import {
  LOCAL_IMAGE_MAILS,
  REMOTE_IMAGE_MAILS,
  SHARED_REMOTE_IMAGE_MAILS,
} from '../support/remote-image-mails';

describe('remote image detection', () => {
  it.each(REMOTE_IMAGE_MAILS)(
    'offers remote images on native for %s kept by the sanitizer',
    (_name, html) => {
      const safe = safeMailHtml(html);

      expect(safe).toContain('cdn.example.org');
      expect(hasNativeRemoteImages(safe)).toBe(true);
    },
  );

  it.each(REMOTE_IMAGE_MAILS)(
    'keeps the shared detector of desktop and apps/mobile unchanged for %s',
    (_name, html) => {
      expect(hasRemoteImages(safeMailHtml(html))).toBe(false);
    },
  );

  it.each(SHARED_REMOTE_IMAGE_MAILS)('offers remote images everywhere for %s', (_name, html) => {
    const safe = safeMailHtml(html);

    expect(hasRemoteImages(safe)).toBe(true);
    expect(hasNativeRemoteImages(safe)).toBe(true);
  });

  it('checks a megabyte of unfinished image-set calls in linear time', () => {
    const html = hostileImageSetMail();
    expect(html.length).toBeGreaterThan(1_000_000);
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    expect(parsed.querySelectorAll('[style]')).toHaveLength(1);

    const started = performance.now();
    const remote = hasNativeRemoteImages(html);
    const elapsed = performance.now() - started;

    expect(remote).toBe(false);
    expect(elapsed).toBeLessThan(REMOTE_CHECK_BUDGET_MS);
  });

  it.each(LOCAL_IMAGE_MAILS)('does not offer remote images for %s', (_name, html) => {
    const safe = safeMailHtml(html);

    expect(hasRemoteImages(safe)).toBe(false);
    expect(hasNativeRemoteImages(safe)).toBe(false);
  });
});
