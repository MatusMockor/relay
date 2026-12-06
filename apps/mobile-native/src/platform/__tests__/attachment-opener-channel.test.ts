import {
  ATTACHMENT_OPEN_LIMIT_BYTES,
  type FromCore,
  WrittenAttachmentFileSchema,
} from '@relay/mobile-core';
import { type Cleanups, startAttachmentCore } from '../../../test/support/attachment-core';
import {
  mobileResults,
  openableOf,
  openerOver,
  pdfMail,
} from '../../../test/support/attachment-opening';
import { recordingShare } from '../../../test/support/recording-share';

const OPEN_FAILED = 'Prílohu sa nepodarilo otvoriť.';
const DOWNLOAD_FAILED = 'Prílohu sa nepodarilo stiahnuť.';

jest.setTimeout(60_000);

const rewriteWritten =
  (rewrite: (data: object) => object) =>
  (message: FromCore): FromCore => {
    if (message.type !== 'mobile.result' || !message.result.ok) {
      return message;
    }
    const written = WrittenAttachmentFileSchema.safeParse(message.result.data);
    if (!written.success) {
      return message;
    }
    return { ...message, result: { ok: true, data: rewrite(written.data) } };
  };

describe('createAttachmentOpener over the core channel', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('asks the core to stream up to the shared attachment limit', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);

    await openerOver(core).open(openableOf(core.message.attachments));

    const asked = core.toCore.flatMap((message) =>
      message.type === 'mobile.invoke' && message.request.kind === 'attachment.file'
        ? [message.request.maxBytes]
        : [],
    );
    expect(ATTACHMENT_OPEN_LIMIT_BYTES).toBe(25_000_000);
    expect(asked).toEqual([ATTACHMENT_OPEN_LIMIT_BYTES]);
  });

  it('refuses to share a file that is not in the folder of the request', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups, {
      fromCore: rewriteWritten((data) => ({
        ...data,
        relativePath: 'open-other-1/zmluva.pdf',
      })),
    });
    const recorder = recordingShare();

    await expect(
      openerOver(core, { share: recorder.share }).open(openableOf(core.message.attachments)),
    ).rejects.toMatchObject({ code: 'internal', message: OPEN_FAILED });

    expect(mobileResults(core.fromCore)).toBe(1);
    expect(recorder.shared).toEqual([]);
  });

  it('reports a failed download when a result arrives without its refusal scope', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups, {
      fromCore: rewriteWritten(() => ({ status: 'too_large', limitBytes: 4_000_000 })),
    });
    const recorder = recordingShare();

    await expect(
      openerOver(core, { share: recorder.share }).open(openableOf(core.message.attachments)),
    ).rejects.toMatchObject({ code: 'internal', message: DOWNLOAD_FAILED });

    expect(recorder.shared).toEqual([]);
  });
});
