import { afterEach, describe, expect, it, vi } from 'vitest';

const MAX_FILENAME_LENGTH = 255;

const endsWithLoneSurrogate = (value: string): boolean => {
  const last = value.charCodeAt(value.length - 1);
  return last >= 0xd800 && last <= 0xdbff;
};

const freshNaming = () => {
  vi.resetModules();
  return import('../../src/services/compose/attachment-naming');
};

describe('attachmentFilename', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('keeps grapheme clusters whole when truncating with Intl.Segmenter', async () => {
    const family = '👨‍👩‍👧';
    const { attachmentFilename } = await freshNaming();

    const name = attachmentFilename([family.repeat(40)]);

    expect(name.length).toBeLessThanOrEqual(MAX_FILENAME_LENGTH);
    expect(name.length % family.length).toBe(0);
  });

  it('truncates by code points when Intl.Segmenter is missing', async () => {
    vi.stubGlobal('Intl', Object.assign(Object.create(Intl), { Segmenter: undefined }));
    const { attachmentFilename } = await freshNaming();

    const name = attachmentFilename(['😀'.repeat(300)]);

    expect(name.length).toBeLessThanOrEqual(MAX_FILENAME_LENGTH);
    expect(name.length).toBeGreaterThan(MAX_FILENAME_LENGTH - 2);
    expect(endsWithLoneSurrogate(name)).toBe(false);
  });
});
