import type { CoreHostInput } from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { AttachmentIdSchema } from '@relay/shared';
import { openDatabase } from '@relay/store-sqlite';
import { File } from 'expo-file-system';
import { type Cleanups, startAttachmentCore } from '../../../test/support/attachment-core';
import {
  carriedContent,
  invokeErrors,
  OPEN_NONCE,
  openableOf,
  openerOver,
  PDF,
  pdfMail,
} from '../../../test/support/attachment-opening';
import {
  attachmentCacheRoot,
  clearAttachmentCache,
  filesInCache,
} from '../../../test/support/cached-files';
import { expungeInbox } from '../../../test/support/greenmail-expunge';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { recordingShare } from '../../../test/support/recording-share';
import { runTappedInProcessCore } from '../../../test/support/tapped-in-process-core';
import { ATTACHMENT_OPEN_LIMIT_BYTES } from '../attachment-opener';

const LARGE = Buffer.alloc(3_000_000, 7);
const TOO_LARGE = 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 4 MB).';
const MESSAGE_TOO_LARGE = 'Správa s touto prílohou je príliš veľká na stiahnutie do telefónu.';
const MISSING = 'Príloha už na serveri nie je. Správa bola asi zmazaná.';

jest.setTimeout(60_000);

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

describe('createAttachmentOpener', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
    clearAttachmentCache();
  });

  it('opens a received PDF', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const attachment = openableOf(core.message.attachments);
    const recorder = recordingShare();
    const opener = openerOver(core, { share: recorder.share });

    await opener.open(attachment);

    const file = new File(attachmentCacheRoot(), attachment.id, OPEN_NONCE, 'zmluva.pdf');
    expect(recorder.shared).toEqual([{ uri: file.uri, contentType: 'application/pdf' }]);
    expect(Buffer.from(await file.bytes()).equals(PDF)).toBe(true);
  });

  it('refuses attachments over 4 MB, the largest size within the memory budget', async () => {
    const core = runTappedInProcessCore(memoryPlatform(NO_DEV_TRUST), memoryDatabase);
    cleanups.push(() => core.connection.shutdown());
    await core.connection.ready;
    const recorder = recordingShare();
    const opener = openerOver(core, { share: recorder.share });

    await expect(
      opener.open({
        id: AttachmentIdSchema.parse('att_scan'),
        filename: 'sken.pdf',
        contentType: 'application/pdf',
        size: ATTACHMENT_OPEN_LIMIT_BYTES + 1,
      }),
    ).rejects.toMatchObject({ code: 'validation_failed', message: TOO_LARGE });

    expect(core.fromCore.filter((message) => message.type === 'invoke.result')).toEqual([]);
    expect(recorder.shared).toEqual([]);
    expect(filesInCache()).toEqual([]);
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
    ).rejects.toMatchObject({
      code: 'validation_failed',
      message: MESSAGE_TOO_LARGE,
    });

    expect(invokeErrors(core.fromCore)).toContain('validation_failed');
    expect(carriedContent(core.fromCore)).toBe(false);
    expect(recorder.shared).toEqual([]);
    expect(filesInCache()).toEqual([]);
  });

  it('reports a missing attachment and leaves no file', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    await expungeInbox(core.mailbox);
    const recorder = recordingShare();
    const opener = openerOver(core, { share: recorder.share });

    await expect(opener.open(openableOf(core.message.attachments))).rejects.toMatchObject({
      code: 'not_found',
      message: MISSING,
    });

    expect(recorder.shared).toEqual([]);
    expect(filesInCache()).toEqual([]);
  });

  it('keeps a hostile filename inside the cache', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const attachment = openableOf(core.message.attachments);
    const recorder = recordingShare();
    const opener = openerOver(core, { share: recorder.share });

    await opener.open({ ...attachment, filename: '../../evil.sh' });

    const file = new File(attachmentCacheRoot(), attachment.id, OPEN_NONCE, 'evil.sh');
    expect(recorder.shared).toEqual([{ uri: file.uri, contentType: 'application/pdf' }]);
    expect(filesInCache()).toEqual([file.uri]);
  });

  it('removes the file when sharing fails', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const opener = openerOver(core, {
      share: recordingShare([new Error('share sheet failed')]).share,
    });

    await expect(opener.open(openableOf(core.message.attachments))).rejects.toMatchObject({
      message: 'Prílohu sa nepodarilo otvoriť.',
    });

    expect(filesInCache()).toEqual([]);
  });

  it('reports a failed download when the core does not answer', async () => {
    const core = runTappedInProcessCore(memoryPlatform(NO_DEV_TRUST), memoryDatabase);
    await core.connection.ready;
    await core.connection.shutdown();
    const opener = openerOver(core);

    await expect(
      opener.open({
        id: AttachmentIdSchema.parse('att_any'),
        filename: 'a.pdf',
        contentType: 'application/pdf',
        size: 100,
      }),
    ).rejects.toMatchObject({ code: 'internal', message: 'Prílohu sa nepodarilo stiahnuť.' });

    expect(filesInCache()).toEqual([]);
  });
});
