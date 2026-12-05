import { AttachmentIdSchema } from '@relay/shared';
import { Directory, File, Paths } from 'expo-file-system';
import { ATTACHMENT_CACHE_FOLDER, ExpoAttachmentCache } from '../attachment-cache';

const PDF_BASE64 = Buffer.from('%PDF-1.7 obsah').toString('base64');
const first = AttachmentIdSchema.parse('att_first');
const second = AttachmentIdSchema.parse('att_second');
const root = new Directory(Paths.cache, ATTACHMENT_CACHE_FOLDER);

const folderTime = (id: string): number =>
  new Directory(root, id).info().modificationTime ?? Number.NaN;

describe('ExpoAttachmentCache', () => {
  afterEach(() => {
    if (root.exists) {
      root.delete();
    }
  });

  it('writes the decoded bytes into the folder of the attachment', async () => {
    const uri = await new ExpoAttachmentCache().write(first, 'zmluva.pdf', PDF_BASE64);

    expect(uri).toBe(new File(root, 'att_first', 'zmluva.pdf').uri);
    expect(Buffer.from(await new File(uri).bytes()).toString()).toBe('%PDF-1.7 obsah');
  });

  it('keeps a name with spaces and diacritics', async () => {
    const uri = await new ExpoAttachmentCache().write(first, 'Faktúra 11 (kópia).pdf', PDF_BASE64);

    expect(new File(uri).exists).toBe(true);
    expect(new Directory(root, 'att_first').list().map((entry) => entry.name)).toEqual([
      'Faktúra 11 (kópia).pdf',
    ]);
  });

  it('replaces an earlier copy of the same attachment', async () => {
    const cache = new ExpoAttachmentCache();
    await cache.write(first, 'stara.pdf', PDF_BASE64);

    await cache.write(first, 'nova.pdf', PDF_BASE64);

    expect(new Directory(root, 'att_first').list().map((entry) => entry.name)).toEqual([
      'nova.pdf',
    ]);
  });

  it('refuses a name that would leave the folder of the attachment', async () => {
    const cache = new ExpoAttachmentCache();

    await expect(cache.write(first, '../../evil.sh', PDF_BASE64)).rejects.toThrow();
    await expect(cache.write(first, 'a/b.pdf', PDF_BASE64)).rejects.toThrow();
    await expect(cache.write(first, '..', PDF_BASE64)).rejects.toThrow();
    await expect(cache.write(first, '', PDF_BASE64)).rejects.toThrow();

    expect(new File(Paths.cache, 'evil.sh').exists).toBe(false);
    expect(new Directory(root, 'att_first').exists).toBe(false);
  });

  it('removes the folder of one attachment', async () => {
    const cache = new ExpoAttachmentCache();
    await cache.write(first, 'a.pdf', PDF_BASE64);
    await cache.write(second, 'b.pdf', PDF_BASE64);

    cache.remove(first);
    cache.remove(first);

    expect(new Directory(root, 'att_first').exists).toBe(false);
    expect(new Directory(root, 'att_second').exists).toBe(true);
  });

  it('sweeps folders older than the limit and keeps newer ones', async () => {
    await new ExpoAttachmentCache().write(first, 'a.pdf', PDF_BASE64);
    await new ExpoAttachmentCache().write(second, 'b.pdf', PDF_BASE64);
    const firstTime = folderTime('att_first');
    expect(folderTime('att_second')).toBeGreaterThan(firstTime);

    await new ExpoAttachmentCache(() => firstTime + 1000).sweep(1000);

    expect(new Directory(root, 'att_first').exists).toBe(false);
    expect(new Directory(root, 'att_second').exists).toBe(true);
  });

  it('sweeps stray files in the cache folder', async () => {
    const stray = new File(root, 'stray.bin');
    root.create({ intermediates: true, idempotent: true });
    await stray.write('x');

    await new ExpoAttachmentCache(() => Number.MAX_SAFE_INTEGER).sweep();

    expect(stray.exists).toBe(false);
  });

  it('sweeps nothing when the cache folder does not exist yet', async () => {
    await expect(new ExpoAttachmentCache().sweep()).resolves.toBeUndefined();
  });
});
