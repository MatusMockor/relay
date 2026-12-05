// @vitest-environment node
import { installMailDom } from '@relay/client/mail-dom';
import { hasNativeRemoteImages, hasRemoteImages, safeMailHtml } from '@relay/client/mail-html';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hostileImageSetMail, REMOTE_CHECK_BUDGET_MS } from '../support/hostile-css';
import { REMOTE_IMAGE_MAILS } from '../support/remote-image-mails';

describe('remote image detection under the worker DOM', () => {
  beforeAll(() => {
    vi.stubGlobal('DOMParser', undefined);
    installMailDom(globalThis);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('checks a megabyte of unfinished image-set calls in linear time', () => {
    const html = hostileImageSetMail();

    const started = performance.now();
    const remote = hasNativeRemoteImages(html);
    const elapsed = performance.now() - started;

    expect(remote).toBe(false);
    expect(elapsed).toBeLessThan(REMOTE_CHECK_BUDGET_MS);
  });

  it.each(REMOTE_IMAGE_MAILS)('offers remote images on native only for %s', (_name, html) => {
    const safe = safeMailHtml(html);

    expect(hasNativeRemoteImages(safe)).toBe(true);
    expect(hasRemoteImages(safe)).toBe(false);
  });
});
