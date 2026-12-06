import { existsSync, mkdtempSync, readdirSync, rmSync, symlinkSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AttachmentCache } from '../src/files/attachment-cache';
import { nodeAttachmentFiles } from './support/node-attachment-files';

const MINUTE = 60_000;
const BOUND = 10 * MINUTE;

describe('AttachmentCache', () => {
  const temporary: string[] = [];

  afterEach(() => {
    temporary.splice(0).forEach((path) => {
      rmSync(path, { recursive: true, force: true });
    });
  });

  const folder = (): string => {
    const path = mkdtempSync(join(tmpdir(), 'relay-attachment-cache-'));
    temporary.push(path);
    return path;
  };

  const namesIn = (root: string): string[] => readdirSync(root).sort();

  it('sweeps every folder at boot', () => {
    const files = nodeAttachmentFiles(join(folder(), 'attachments'));
    expect(files.create('leftover-1/zmluva.pdf')).toBe(true);
    expect(files.create('leftover-2/.attachment.part')).toBe(true);

    const removed = new AttachmentCache(files).sweep(BOUND, Date.now());

    expect(removed).toBe(2);
    expect(namesIn(files.root)).toEqual([]);
  });

  it('sweeps folders older than the bound', () => {
    const files = nodeAttachmentFiles(join(folder(), 'attachments'));
    const cache = new AttachmentCache(files);
    const old = cache.newFolder('open-old-1');
    const recent = cache.newFolder('open-new-1');
    expect(files.create(cache.published(old, 'stara.pdf'))).toBe(true);
    expect(files.create(cache.published(recent, 'nova.pdf'))).toBe(true);
    const now = Date.now();
    const earlier = new Date(now - BOUND - MINUTE);
    utimesSync(join(files.root, old), earlier, earlier);

    const removed = cache.sweep(BOUND, now);

    expect(removed).toBe(1);
    expect(namesIn(files.root)).toEqual(['open-new-1']);
    expect(cache.published(recent, 'nova.pdf')).toBe('open-new-1/nova.pdf');
  });

  it('refuses paths outside the root', () => {
    const base = folder();
    const outside = join(base, 'outside');
    const files = nodeAttachmentFiles(join(base, 'attachments'));
    expect(files.create('outside-ok/x')).toBe(true);
    rmSync(join(files.root, 'outside-ok'), { recursive: true });
    symlinkSync(base, join(files.root, 'link-folder'));
    const cache = new AttachmentCache(files);
    const bytes = new Uint8Array([1, 2, 3]);

    expect(files.create('../x')).toBe(false);
    expect(files.create(join(outside, 'x'))).toBe(false);
    expect(files.create('/etc/x')).toBe(false);
    expect(files.create('link-folder/x')).toBe(false);
    expect(files.append('link-folder/x', bytes)).toBe(false);
    expect(files.move('link-folder/x', 'safe-folder/x')).toBe(false);
    expect(files.remove('link-folder/attachments')).toBe(false);
    expect(files.remove('..')).toBe(false);
    expect(files.remove('link-folder')).toBe(false);
    expect(() => cache.newFolder('../x')).toThrow();
    expect(() => cache.published('open-new-1', '../x')).toThrow();
    expect(() => cache.published('../x', 'a.pdf')).toThrow();

    expect(existsSync(join(base, 'x'))).toBe(false);
    expect(existsSync(outside)).toBe(false);
    expect(existsSync(join(files.root, 'attachments'))).toBe(false);
    expect(namesIn(base)).toEqual(['attachments']);
    expect(cache.sweep(BOUND, Date.now())).toBe(0);
    expect(namesIn(files.root)).toEqual(['link-folder']);
  });
});
