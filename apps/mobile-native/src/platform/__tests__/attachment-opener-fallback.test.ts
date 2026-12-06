import { type Cleanups, startAttachmentCore } from '../../../test/support/attachment-core';
import { mobileResults, openableOf, openerOver } from '../../../test/support/attachment-opening';
import { recordingShare } from '../../../test/support/recording-share';

const CONTENT_TOO_LARGE = 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 4 MB).';
const SOURCE_TOO_LARGE =
  'Správa s touto prílohou je príliš veľká na stiahnutie do telefónu (viac ako 6,5 MB).';

jest.setTimeout(120_000);

const unmatchedMail = (bytes: number) => ({
  subject: 'Veľká stránka',
  text: 'Stránka sa číta zo zdroja správy.',
  attachments: [
    {
      filename: 'stranka.html',
      content: Buffer.alloc(bytes, 'a'),
      contentType: 'text/x-amp-html',
      contentDisposition: 'inline' as const,
      contentTransferEncoding: 'base64' as const,
    },
  ],
});

describe('createAttachmentOpener through the source fallback', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const expectRefusal = async (bytes: number, message: string): Promise<void> => {
    const core = await startAttachmentCore(unmatchedMail(bytes), cleanups);
    const recorder = recordingShare();

    await expect(
      openerOver(core, { share: recorder.share }).open(openableOf(core.message.attachments)),
    ).rejects.toMatchObject({ code: 'validation_failed', message });

    expect(mobileResults(core.fromCore)).toBe(1);
    expect(recorder.shared).toEqual([]);
    expect(core.cache.filesUnderRoot()).toEqual([]);
  };

  it('shows message-size copy when the message is over the source cap', async () => {
    await expectRefusal(6_000_000, SOURCE_TOO_LARGE);
  });

  it('shows the attachment cap when the decoded content is over it', async () => {
    await expectRefusal(4_500_000, CONTENT_TOO_LARGE);
  });
});
