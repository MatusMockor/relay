import { AttachmentIdSchema } from '@relay/shared';
import { Directory, File, Paths } from 'expo-file-system';
import { ATTACHMENT_CACHE_FOLDER, ExpoAttachmentCache } from '../attachment-cache';

const PDF_BASE64 = Buffer.from('%PDF-1.7 obsah').toString('base64');
const first = AttachmentIdSchema.parse('att_first');
const second = AttachmentIdSchema.parse('att_second');
const root = new Directory(Paths.cache, ATTACHMENT_CACHE_FOLDER);
const NONCE = 'n1';

const fixedCache = (): ExpoAttachmentCache => new ExpoAttachmentCache({ nonce: () => NONCE });

const namesIn = (...path: string[]): string[] =>
  new Directory(root, ...path).list().map((entry) => entry.name);

describe('ExpoAttachmentCache', () => {
  afterEach(() => {
    if (root.exists) {
      root.delete();
    }
  });

  it('writes the decoded bytes into its own folder under the attachment', async () => {
    const { uri } = await fixedCache().write(first, 'zmluva.pdf', PDF_BASE64);

    expect(uri).toBe(new File(root, 'att_first', NONCE, 'zmluva.pdf').uri);
    expect(Buffer.from(await new File(uri).bytes()).toString()).toBe('%PDF-1.7 obsah');
    expect(namesIn('att_first', NONCE)).toEqual(['zmluva.pdf']);
  });

  it('never shows a partly written file under the final name', async () => {
    const final = new File(root, 'att_first', NONCE, 'zmluva.pdf');

    const writing = fixedCache().write(first, 'zmluva.pdf', PDF_BASE64);
    const visibleWhileWriting = final.exists;
    await writing;

    expect(visibleWhileWriting).toBe(false);
    expect(final.exists).toBe(true);
  });

  it('keeps a name with spaces and diacritics', async () => {
    const { uri } = await fixedCache().write(first, 'Faktúra 11 (kópia).pdf', PDF_BASE64);

    expect(new File(uri).exists).toBe(true);
    expect(namesIn('att_first', NONCE)).toEqual(['Faktúra 11 (kópia).pdf']);
  });

  it('keeps two writes of the same attachment apart', async () => {
    const cache = new ExpoAttachmentCache();
    const earlier = await cache.write(first, 'zmluva.pdf', PDF_BASE64);
    const later = await cache.write(first, 'zmluva.pdf', PDF_BASE64);

    earlier.remove();

    expect(later.uri).not.toBe(earlier.uri);
    expect(new File(earlier.uri).exists).toBe(false);
    expect(new File(later.uri).exists).toBe(true);
  });

  it('removes the folders of earlier opens older than ten minutes on a new open', async () => {
    let now = 1_000_000;
    let sequence = 0;
    const cache = new ExpoAttachmentCache({
      nonce: () => {
        sequence += 1;
        return `n${String(sequence)}`;
      },
      now: () => now,
    });
    const old = await cache.write(first, 'stara.pdf', PDF_BASE64);
    now += 5 * 60_000;
    const recent = await cache.write(first, 'nova.pdf', PDF_BASE64);
    now += 5 * 60_000 + 1;

    const latest = await cache.write(second, 'posledna.pdf', PDF_BASE64);

    expect(new Directory(root, 'att_first', 'n1').exists).toBe(false);
    expect(new File(old.uri).exists).toBe(false);
    expect(new File(recent.uri).exists).toBe(true);
    expect(new File(latest.uri).exists).toBe(true);
  });

  it('refuses a name that would leave the folder of the attachment', async () => {
    const cache = fixedCache();

    await expect(cache.write(first, '../../evil.sh', PDF_BASE64)).rejects.toThrow();
    await expect(cache.write(first, 'a/b.pdf', PDF_BASE64)).rejects.toThrow();
    await expect(cache.write(first, '..', PDF_BASE64)).rejects.toThrow();
    await expect(cache.write(first, '', PDF_BASE64)).rejects.toThrow();

    expect(new File(Paths.cache, 'evil.sh').exists).toBe(false);
    expect(new Directory(root, 'att_first').exists).toBe(false);
  });

  it('leaves what it did not create when its folder cannot be made', async () => {
    const blocker = new File(root, 'att_first', NONCE);
    blocker.create({ intermediates: true });

    await expect(fixedCache().write(first, 'zmluva.pdf', PDF_BASE64)).rejects.toThrow();

    expect(blocker.exists).toBe(true);
    expect(namesIn('att_first')).toEqual([NONCE]);
  });

  it('sweeps every entry at start, also fresh leftovers of a killed write', async () => {
    await fixedCache().write(first, 'zmluva.pdf', PDF_BASE64);
    const leftover = new File(root, 'att_second', 'n2', '.part');
    leftover.create({ intermediates: true });

    await new ExpoAttachmentCache().sweep();

    expect(root.exists).toBe(false);
  });

  it('sweeps nothing when the cache folder does not exist yet', async () => {
    await expect(new ExpoAttachmentCache().sweep()).resolves.toBeUndefined();
  });
});
