import { ATTACHMENT_OPEN_LIMIT_BYTES } from '@relay/mobile-core';
import { type Cleanups, startAttachmentCore } from '../../../test/support/attachment-core';
import {
  mobileErrors,
  mobileResults,
  OPEN_NONCE,
  openableOf,
  openerOver,
  pdfMail,
} from '../../../test/support/attachment-opening';
import { recordingShare } from '../../../test/support/recording-share';
import { fileUriOf } from '../file-uri';

const QUOTED_TWENTY_MB_STORED = 62_400_000;
const ESCAPED_BYTES = 300_000;
const ESCAPED_LIMIT = 500_000;
const BASE64_SHARE = 0.7;
const QUOTED_PRINTABLE_SHARE = 0.3;
const SOFT_BROKEN_BYTES = 150_000;
const SOFT_BROKEN_LIMIT = 170_000;
const TOO_LARGE = 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 1 MB).';
const LIMIT_TOO_LARGE = 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 25 MB).';

const softBrokenPart = (bytes: number): string =>
  [
    'Content-Type: application/octet-stream; name="riadky.bin"',
    'Content-Transfer-Encoding: quoted-printable',
    'Content-Disposition: attachment; filename="riadky.bin"',
    '',
    'a=\r\n'.repeat(bytes),
  ].join('\r\n');

jest.setTimeout(60_000);

describe('createAttachmentOpener size limits', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('lets the stored size of a 20 MB quoted-printable attachment reach the core', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const recorder = recordingShare();

    await openerOver(core, { share: recorder.share }).open({
      ...openableOf(core.message.attachments),
      size: QUOTED_TWENTY_MB_STORED,
    });

    expect(mobileResults(core.fromCore)).toBe(1);
    expect(recorder.shared).toEqual([
      { uri: fileUriOf(core.root, `${OPEN_NONCE}/zmluva.pdf`), contentType: 'application/pdf' },
    ]);
  });

  it('opens a quoted-printable attachment whose encoded size is three times its content', async () => {
    const content = Buffer.alloc(ESCAPED_BYTES, 0xff);
    const core = await startAttachmentCore(
      {
        subject: 'Zakódované dáta',
        text: 'Posielam dáta.',
        attachments: [
          { filename: 'data.bin', content, contentTransferEncoding: 'quoted-printable' },
        ],
      },
      cleanups,
    );
    const attachment = openableOf(core.message.attachments);
    const recorder = recordingShare();

    await openerOver(core, { share: recorder.share, maxBytes: ESCAPED_LIMIT }).open(attachment);

    expect(attachment.size * BASE64_SHARE).toBeGreaterThan(ESCAPED_LIMIT);
    expect(recorder.shared).toEqual([
      {
        uri: fileUriOf(core.root, `${OPEN_NONCE}/data.bin`),
        contentType: 'application/octet-stream',
      },
    ]);
    expect(core.cache.filesUnderRoot()).toEqual([`${OPEN_NONCE}/data.bin`]);
  });

  it('opens a quoted-printable attachment whose soft line breaks inflate its stored size', async () => {
    const core = await startAttachmentCore(
      {
        subject: 'Zalomené dáta',
        text: 'Posielam dáta so zalomenými riadkami.',
        attachments: [{ raw: softBrokenPart(SOFT_BROKEN_BYTES) }],
      },
      cleanups,
    );
    const attachment = openableOf(core.message.attachments);
    const recorder = recordingShare();

    await openerOver(core, { share: recorder.share, maxBytes: SOFT_BROKEN_LIMIT }).open(attachment);

    expect(attachment.size * QUOTED_PRINTABLE_SHARE).toBeGreaterThan(SOFT_BROKEN_LIMIT);
    expect(recorder.shared).toEqual([
      {
        uri: fileUriOf(core.root, `${OPEN_NONCE}/riadky.bin`),
        contentType: 'application/octet-stream',
      },
    ]);
    expect(core.cache.filesUnderRoot()).toEqual([`${OPEN_NONCE}/riadky.bin`]);
  });

  it('refuses an attachment whose payload exceeds the limit despite small metadata', async () => {
    const core = await startAttachmentCore(
      {
        subject: 'Veľká príloha',
        text: 'Tri megabajty.',
        attachments: [{ filename: 'velka.bin', content: Buffer.alloc(3_000_000, 7) }],
      },
      cleanups,
    );
    const recorder = recordingShare();
    const opener = openerOver(core, { share: recorder.share, maxBytes: 1_000_000 });

    await expect(
      opener.open({ ...openableOf(core.message.attachments), size: 10 }),
    ).rejects.toMatchObject({ code: 'validation_failed', message: TOO_LARGE });

    expect(mobileErrors(core.fromCore)).toEqual([]);
    expect(recorder.shared).toEqual([]);
    expect(core.cache.filesUnderRoot()).toEqual([]);
  });

  it('shows the open limit when a section open is over it', async () => {
    const core = await startAttachmentCore(
      {
        subject: 'Príliš veľká zmluva',
        text: 'Viac ako dvadsaťpäť megabajtov.',
        attachments: [
          {
            filename: 'obrovska.pdf',
            content: Buffer.alloc(ATTACHMENT_OPEN_LIMIT_BYTES + 1, 7),
            contentType: 'application/pdf',
          },
        ],
      },
      cleanups,
    );
    const recorder = recordingShare();

    await expect(
      openerOver(core, { share: recorder.share }).open(openableOf(core.message.attachments)),
    ).rejects.toMatchObject({ code: 'validation_failed', message: LIMIT_TOO_LARGE });

    expect(mobileResults(core.fromCore)).toBe(1);
    expect(recorder.shared).toEqual([]);
    expect(core.cache.filesUnderRoot()).toEqual([]);
  }, 240_000);
});
