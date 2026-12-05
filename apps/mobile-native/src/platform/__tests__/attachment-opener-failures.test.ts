import { File } from 'expo-file-system';
import { waitFor } from '@testing-library/react-native';
import { type Cleanups, startAttachmentCore } from '../../../test/support/attachment-core';
import {
  carriedContent,
  invokeErrors,
  OPEN_NONCE,
  openableOf,
  openerOver,
  pdfMail,
} from '../../../test/support/attachment-opening';
import {
  attachmentCacheRoot,
  clearAttachmentCache,
  filesInCache,
} from '../../../test/support/cached-files';
import { ExpoAttachmentCache } from '../attachment-cache';

const OPEN_FAILED = 'Prílohu sa nepodarilo otvoriť.';

jest.setTimeout(60_000);

const heldFirstShare = () => {
  const shared: string[] = [];
  const failFirst: (() => void)[] = [];
  return {
    shared,
    failFirst,
    share: (uri: string): Promise<void> => {
      shared.push(uri);
      if (shared.length > 1) {
        return Promise.resolve();
      }
      return new Promise((_resolve, reject) => {
        failFirst.push(() => {
          reject(new Error('share sheet failed'));
        });
      });
    },
  };
};

describe('createAttachmentOpener failures', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
    clearAttachmentCache();
  });

  it('names the message, not the attachment, when the message source is too large', async () => {
    const core = await startAttachmentCore(
      {
        subject: 'Dve prílohy',
        text: 'Malá a veľká.',
        attachments: [
          { filename: 'mala.bin', content: Buffer.alloc(600_000, 1) },
          { filename: 'velka.bin', content: Buffer.alloc(1_900_000, 2) },
        ],
      },
      cleanups,
    );
    const attachment = openableOf(core.message.attachments, 'mala.bin');
    expect(attachment.size).toBeLessThan(1_000_000);

    await expect(openerOver(core, { maxBytes: 1_000_000 }).open(attachment)).rejects.toMatchObject({
      code: 'validation_failed',
      message: 'Správa s touto prílohou je príliš veľká na stiahnutie do telefónu.',
    });

    expect(invokeErrors(core.fromCore)).toContain('validation_failed');
    expect(carriedContent(core.fromCore)).toBe(false);
    expect(filesInCache()).toEqual([]);
  });

  it('reports a failed write and leaves no partial file', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const attachment = openableOf(core.message.attachments);
    const blocker = new File(attachmentCacheRoot(), attachment.id, OPEN_NONCE);
    blocker.create({ intermediates: true });
    const shared: string[] = [];

    await expect(
      openerOver(core, {
        share: (uri) => {
          shared.push(uri);
          return Promise.resolve();
        },
      }).open(attachment),
    ).rejects.toMatchObject({ message: OPEN_FAILED });

    expect(shared).toEqual([]);
    expect(filesInCache()).toEqual([blocker.uri]);
  });

  it('keeps two opens of the same attachment from deleting each other', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const attachment = openableOf(core.message.attachments);
    const shares = heldFirstShare();
    const opener = openerOver(core, { share: shares.share, cache: new ExpoAttachmentCache() });

    const first = opener.open(attachment);
    await waitFor(() => {
      expect(shares.failFirst).toHaveLength(1);
    });
    const second = opener.open(attachment);
    shares.failFirst[0]?.();

    await expect(first).rejects.toMatchObject({ message: OPEN_FAILED });
    await second;
    const [firstUri, secondUri] = shares.shared;
    expect(firstUri).not.toBe(secondUri);
    expect(filesInCache()).toEqual([secondUri]);
  });
});
