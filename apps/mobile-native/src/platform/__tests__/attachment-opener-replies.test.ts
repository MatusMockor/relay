import { waitFor } from '@testing-library/react-native';
import { type Cleanups, startAttachmentCore } from '../../../test/support/attachment-core';
import {
  contentReplies,
  openableOf,
  openerOver,
  pdfMail,
  rewritingContent,
} from '../../../test/support/attachment-opening';
import { clearAttachmentCache, filesInCache } from '../../../test/support/cached-files';
import { recordingShare } from '../../../test/support/recording-share';
import { ExpoAttachmentCache } from '../attachment-cache';

const DOWNLOAD_FAILED = 'Prílohu sa nepodarilo stiahnuť.';

jest.setTimeout(60_000);

const heldShares = () => {
  const shared: string[] = [];
  const release: (() => void)[] = [];
  return {
    shared,
    release,
    share: (uri: string): Promise<void> => {
      shared.push(uri);
      return new Promise((resolve) => {
        release.push(resolve);
      });
    },
  };
};

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 50));

describe('createAttachmentOpener replies', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
    clearAttachmentCache();
  });

  it('shows the generic failure for a malformed reply and leaves no file', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const recorder = recordingShare();
    const bridge = rewritingContent(core, (data) => ({
      ...(data as object),
      contentBase64: 'toto nie je base64!',
    }));

    await expect(
      openerOver(core, { bridge, share: recorder.share }).open(
        openableOf(core.message.attachments),
      ),
    ).rejects.toMatchObject({ message: DOWNLOAD_FAILED });

    expect(recorder.shared).toEqual([]);
    expect(filesInCache()).toEqual([]);
  });

  it('refuses a reply that decodes to more than the requested limit', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const recorder = recordingShare();
    const bridge = rewritingContent(core, (data) => ({
      ...(data as object),
      contentBase64: Buffer.alloc(100_001, 1).toString('base64'),
    }));
    const opener = openerOver(core, { bridge, share: recorder.share, maxBytes: 100_000 });

    await expect(opener.open(openableOf(core.message.attachments))).rejects.toMatchObject({
      message: DOWNLOAD_FAILED,
    });

    expect(recorder.shared).toEqual([]);
    expect(filesInCache()).toEqual([]);
  });

  it('opens one attachment at a time and runs a waiting tap after the share sheet closes', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const attachment = openableOf(core.message.attachments);
    const shares = heldShares();
    const requests: string[] = [];
    const bridge = rewritingContent(core, (data) => data, requests);
    const opener = openerOver(core, {
      bridge,
      share: shares.share,
      cache: new ExpoAttachmentCache(),
    });

    const first = opener.open(attachment);
    await waitFor(() => {
      expect(shares.release).toHaveLength(1);
    });
    const second = opener.open({ ...attachment, filename: 'kopia.pdf' });
    await settle();

    expect(requests).toEqual(['local.attachments.content']);
    expect(shares.shared).toHaveLength(1);

    shares.release[0]?.();
    await first;
    await waitFor(() => {
      expect(shares.release).toHaveLength(2);
    });
    shares.release[1]?.();
    await second;

    expect(requests).toHaveLength(2);
    expect(contentReplies(core.fromCore)).toBe(2);
    expect(shares.shared[1]).toMatch(/kopia\.pdf$/);
  });
});
