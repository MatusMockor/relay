import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FeedError } from '../release-tools/feed-error.ts';
import {
  parseUpdateManifest,
  serializeUpdateManifest,
  type UpdateManifest,
} from '../release-tools/update-manifest.ts';

const fixture = (name: string): UpdateManifest =>
  parseUpdateManifest(readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8'), name);

describe('parseUpdateManifest', () => {
  it('reads an electron-builder manifest', () => {
    const manifest = fixture('latest-mac-arm64.yml');

    expect(manifest.version).toBe('1.2.0');
    expect(manifest.files).toHaveLength(1);
    expect(manifest.files[0]).toMatchObject({
      url: 'relay-1.2.0-arm64-mac.zip',
      size: 101,
      blockMapSize: 11,
    });
  });

  it('rejects an entry without an integer size', () => {
    expect(() => fixture('latest-mac-missing-size.yml')).toThrow(FeedError);
  });

  it('rejects a manifest without files', () => {
    expect(() => parseUpdateManifest('version: 1.2.0\nfiles: []\n', 'empty.yml')).toThrow(
      /empty\.yml/,
    );
  });

  it('rejects a document that is not a manifest', () => {
    expect(() => parseUpdateManifest('just text', 'text.yml')).toThrow(FeedError);
  });
});

describe('serializeUpdateManifest', () => {
  it('writes a manifest that parses back to the same content', () => {
    const manifest = fixture('latest-mac-arm64.yml');

    expect(parseUpdateManifest(serializeUpdateManifest(manifest), 'again.yml')).toEqual(manifest);
  });
});
