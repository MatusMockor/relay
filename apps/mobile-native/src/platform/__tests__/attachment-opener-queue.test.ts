import type { CoreConnection, MobileRequest } from '@relay/mobile-core';
import { waitFor } from '@testing-library/react-native';
import { type Cleanups, startAttachmentCore } from '../../../test/support/attachment-core';
import { openableOf, openerOver, pdfMail } from '../../../test/support/attachment-opening';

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

describe('createAttachmentOpener queue', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('opens one attachment at a time and runs a waiting tap after the share sheet closes', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const attachment = openableOf(core.message.attachments);
    const shares = heldShares();
    const folders: string[] = [];
    const request: CoreConnection['request'] = (input) => {
      const sent: MobileRequest = input;
      folders.push(sent.kind === 'attachment.file' ? sent.folder : sent.kind);
      return core.connection.request(input);
    };
    const opener = openerOver(core, { request, share: shares.share });

    const first = opener.open(attachment);
    await waitFor(() => {
      expect(shares.release).toHaveLength(1);
    });
    const second = opener.open(attachment);
    await settle();

    expect(folders).toEqual(['open-nonce-1']);
    expect(shares.shared).toHaveLength(1);

    shares.release[0]?.();
    await first;
    await waitFor(() => {
      expect(shares.release).toHaveLength(2);
    });
    shares.release[1]?.();
    await second;

    expect(folders).toEqual(['open-nonce-1', 'open-nonce-2']);
    expect(shares.shared[1]).toMatch(/\/open-nonce-2\/zmluva\.pdf$/);
    expect(core.cache.filesUnderRoot()).toEqual([
      'open-nonce-1/zmluva.pdf',
      'open-nonce-2/zmluva.pdf',
    ]);
  });
});
