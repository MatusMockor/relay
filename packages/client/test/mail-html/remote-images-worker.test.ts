// @vitest-environment node
import { installMailDom } from '@relay/client/mail-dom';
import { hasRemoteImages, safeMailHtml } from '@relay/client/mail-html';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { REMOTE_IMAGE_MAILS } from '../support/remote-image-mails';

describe('remote image detection under the worker DOM', () => {
  beforeAll(() => {
    vi.stubGlobal('DOMParser', undefined);
    installMailDom(globalThis);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it.each(REMOTE_IMAGE_MAILS)('offers remote images for %s', (_name, html) => {
    expect(hasRemoteImages(safeMailHtml(html))).toBe(true);
  });
});
