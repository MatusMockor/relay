import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ATTACHMENT_OPEN_LIMIT_BYTES,
  type AttachmentFileResult,
  type CoreConnection,
  type CoreHostInput,
  type FromCore,
} from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { AttachmentIdSchema } from '@relay/shared';
import { openDatabase } from '@relay/store-sqlite';
import { type Cleanups, startAttachmentCore } from '../../../test/support/attachment-core';
import {
  largestReply,
  mobileErrors,
  OPEN_NONCE,
  openableOf,
  openerOver,
  PDF,
  pdfMail,
} from '../../../test/support/attachment-opening';
import { expungeInbox } from '../../../test/support/greenmail-expunge';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { recordingShare } from '../../../test/support/recording-share';
import { runTappedInProcessCore } from '../../../test/support/tapped-in-process-core';
import { fileUriOf } from '../file-uri';

const LARGE = Buffer.alloc(3_000_000, 7);
const TOO_LARGE = 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 1 MB).';
const LIMIT_TOO_LARGE = 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 25 MB).';
const MISSING = 'Príloha už na serveri nie je. Správa bola asi zmazaná.';
const OPEN_FAILED = 'Prílohu sa nepodarilo otvoriť.';
const FALLBACK_TOO_LARGE = 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 4 MB).';
const FILE_SCHEME = 'file://';

jest.setTimeout(60_000);

const mobileResults = (messages: readonly FromCore[]): number =>
  messages.filter((message) => message.type === 'mobile.result').length;

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

describe('createAttachmentOpener', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('opens a received PDF', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const recorder = recordingShare();

    await openerOver(core, { share: recorder.share }).open(openableOf(core.message.attachments));

    const relativePath = `${OPEN_NONCE}/zmluva.pdf`;
    expect(recorder.shared).toEqual([
      { uri: fileUriOf(core.root, relativePath), contentType: 'application/pdf' },
    ]);
    expect(readFileSync(join(core.root, relativePath)).equals(PDF)).toBe(true);
    expect(largestReply(core.fromCore)).toBeLessThan(4_096);
  });

  it('opens a file whose name has # and ?', async () => {
    const name = 'faktúra #12?.pdf';
    const core = await startAttachmentCore(
      {
        subject: 'Faktúra',
        text: 'Posielam faktúru.',
        attachments: [{ filename: name, content: PDF, contentType: 'application/pdf' }],
      },
      cleanups,
    );
    const recorder = recordingShare();

    await openerOver(core, { share: recorder.share }).open(openableOf(core.message.attachments));

    const uri = recorder.shared[0]?.uri ?? '';
    const path = uri.slice(FILE_SCHEME.length);
    expect(uri.startsWith(FILE_SCHEME)).toBe(true);
    expect(uri.endsWith('/fakt%C3%BAra%20%2312%3F.pdf')).toBe(true);
    expect(path).not.toMatch(/[#?]/);
    expect(decodeURIComponent(path)).toBe(join(core.root, OPEN_NONCE, name));
    expect(existsSync(decodeURIComponent(path))).toBe(true);
  });

  it('leaves a stored size that may still fit when decoded to the streaming limit', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const recorder = recordingShare();

    await openerOver(core, { share: recorder.share }).open({
      ...openableOf(core.message.attachments),
      size: ATTACHMENT_OPEN_LIMIT_BYTES * 1.3,
    });

    expect(mobileResults(core.fromCore)).toBe(1);
    expect(recorder.shared).toEqual([
      {
        uri: fileUriOf(core.root, `${OPEN_NONCE}/zmluva.pdf`),
        contentType: 'application/pdf',
      },
    ]);
  });

  it('refuses at once a stored size that cannot fit even when encoded', async () => {
    const core = runTappedInProcessCore(memoryPlatform(NO_DEV_TRUST), memoryDatabase);
    cleanups.push(() => core.connection.shutdown());
    await core.connection.ready;
    const recorder = recordingShare();

    await expect(
      openerOver(core, { share: recorder.share }).open({
        id: AttachmentIdSchema.parse('att_scan'),
        filename: 'sken.pdf',
        contentType: 'application/pdf',
        size: ATTACHMENT_OPEN_LIMIT_BYTES * 1.5,
      }),
    ).rejects.toMatchObject({ code: 'validation_failed', message: LIMIT_TOO_LARGE });

    expect(mobileResults(core.fromCore)).toBe(0);
    expect(recorder.shared).toEqual([]);
  });

  it('asks the core to stream up to the shared attachment limit', async () => {
    const asked: number[] = [];
    const data: AttachmentFileResult = {
      status: 'written',
      relativePath: 'open-nonce-1/zmluva.pdf',
      filename: 'zmluva.pdf',
      contentType: 'application/pdf',
      size: 10,
    };
    const request = ((input: { readonly maxBytes?: number }) => {
      asked.push(input.maxBytes ?? 0);
      return Promise.resolve({ ok: true, data });
    }) as CoreConnection['request'];

    await openerOver({ connection: { request } }).open({
      id: AttachmentIdSchema.parse('att_any'),
      filename: 'zmluva.pdf',
      contentType: 'application/pdf',
      size: 10,
    });

    expect(ATTACHMENT_OPEN_LIMIT_BYTES).toBe(25_000_000);
    expect(asked).toEqual([ATTACHMENT_OPEN_LIMIT_BYTES]);
  });

  it('refuses to share a file that is not in the folder of the request', async () => {
    const recorder = recordingShare();
    const data: AttachmentFileResult = {
      status: 'written',
      relativePath: 'open-other-1/zmluva.pdf',
      filename: 'zmluva.pdf',
      contentType: 'application/pdf',
      size: 10,
    };
    const request = (() => Promise.resolve({ ok: true, data })) as CoreConnection['request'];

    await expect(
      openerOver({ connection: { request } }, { share: recorder.share }).open({
        id: AttachmentIdSchema.parse('att_any'),
        filename: 'zmluva.pdf',
        contentType: 'application/pdf',
        size: 10,
      }),
    ).rejects.toMatchObject({ code: 'internal', message: OPEN_FAILED });

    expect(recorder.shared).toEqual([]);
  });

  it('refuses an attachment whose payload exceeds the limit despite small metadata', async () => {
    const core = await startAttachmentCore(
      {
        subject: 'Veľká príloha',
        text: 'Tri megabajty.',
        attachments: [{ filename: 'velka.bin', content: LARGE }],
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

  it('shows the source fallback cap when an unmatched attachment is over it', async () => {
    const core = await startAttachmentCore(
      {
        subject: 'Veľká stránka',
        text: 'Stránka sa číta zo zdroja správy.',
        attachments: [
          {
            filename: 'stranka.html',
            content: Buffer.alloc(6_000_000, 'a'),
            contentType: 'text/x-amp-html',
            contentDisposition: 'inline',
            contentTransferEncoding: 'base64',
          },
        ],
      },
      cleanups,
    );
    const recorder = recordingShare();

    await expect(
      openerOver(core, { share: recorder.share }).open(openableOf(core.message.attachments)),
    ).rejects.toMatchObject({ code: 'validation_failed', message: FALLBACK_TOO_LARGE });

    expect(mobileResults(core.fromCore)).toBe(1);
    expect(recorder.shared).toEqual([]);
    expect(core.cache.filesUnderRoot()).toEqual([]);
  }, 120_000);

  it('reports a missing attachment', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    await expungeInbox(core.mailbox);
    const recorder = recordingShare();

    await expect(
      openerOver(core, { share: recorder.share }).open(openableOf(core.message.attachments)),
    ).rejects.toMatchObject({ code: 'not_found', message: MISSING });

    expect(recorder.shared).toEqual([]);
    expect(core.cache.filesUnderRoot()).toEqual([]);
  });

  it('keeps the file for the sweep when sharing fails', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const opener = openerOver(core, {
      share: recordingShare([new Error('share sheet failed')]).share,
    });

    await expect(opener.open(openableOf(core.message.attachments))).rejects.toMatchObject({
      message: OPEN_FAILED,
    });
    const kept = core.cache.filesUnderRoot();
    await core.connection.shutdown();
    const next = runTappedInProcessCore(
      memoryPlatform(NO_DEV_TRUST),
      memoryDatabase,
      core.cache.files,
    );
    cleanups.push(() => next.connection.shutdown());
    await next.connection.ready;
    const sweep = await next.connection.request({ kind: 'attachment.sweep' });

    expect(kept).toEqual([`${OPEN_NONCE}/zmluva.pdf`]);
    expect(sweep).toEqual({ ok: true, data: { removed: 1 } });
    expect(core.cache.files.list()).toEqual([]);
  });

  it('reports a failed download when the core does not answer', async () => {
    const core = runTappedInProcessCore(memoryPlatform(NO_DEV_TRUST), memoryDatabase);
    await core.connection.ready;
    await core.connection.shutdown();

    await expect(
      openerOver(core).open({
        id: AttachmentIdSchema.parse('att_any'),
        filename: 'a.pdf',
        contentType: 'application/pdf',
        size: 100,
      }),
    ).rejects.toMatchObject({ code: 'internal', message: 'Prílohu sa nepodarilo stiahnuť.' });
  });
});
