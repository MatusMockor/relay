import { ATTACHMENT_OPEN_LIMIT_BYTES } from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { AttachmentIdSchema } from '@relay/shared';
import {
  type Cleanups,
  memoryDatabase,
  startAttachmentCore,
} from '../../../test/support/attachment-core';
import {
  mobileErrors,
  mobileResults,
  OPEN_NONCE,
  openableOf,
  openerOver,
  pdfMail,
} from '../../../test/support/attachment-opening';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { recordingShare } from '../../../test/support/recording-share';
import { runTappedInProcessCore } from '../../../test/support/tapped-in-process-core';
import { fileUriOf } from '../file-uri';

const QUOTED_TWENTY_MB_STORED = 62_400_000;
const ESCAPED_BYTES = 300_000;
const ESCAPED_LIMIT = 500_000;
const BASE64_SHARE = 0.7;
const TOO_LARGE = 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 1 MB).';
const LIMIT_TOO_LARGE = 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 25 MB).';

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

  it('refuses at once a stored size that cannot fit in any encoding', async () => {
    const core = runTappedInProcessCore(memoryPlatform(NO_DEV_TRUST), memoryDatabase);
    cleanups.push(() => core.connection.shutdown());
    await core.connection.ready;
    const recorder = recordingShare();

    await expect(
      openerOver(core, { share: recorder.share }).open({
        id: AttachmentIdSchema.parse('att_scan'),
        filename: 'sken.pdf',
        contentType: 'application/pdf',
        size: ATTACHMENT_OPEN_LIMIT_BYTES * 4,
      }),
    ).rejects.toMatchObject({ code: 'validation_failed', message: LIMIT_TOO_LARGE });

    expect(mobileResults(core.fromCore)).toBe(0);
    expect(recorder.shared).toEqual([]);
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
