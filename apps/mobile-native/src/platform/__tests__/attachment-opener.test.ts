import { randomBytes } from 'node:crypto';
import type { CoreHostInput, FromCore } from '@relay/mobile-core';
import { NO_DEV_TRUST } from '@relay/react-native-node/sockets';
import { type AttachmentMeta, AttachmentIdSchema } from '@relay/shared';
import { openDatabase } from '@relay/store-sqlite';
import { File } from 'expo-file-system';
import { type Cleanups, startAttachmentCore } from '../../../test/support/attachment-core';
import {
  attachmentCacheRoot,
  clearAttachmentCache,
  filesInCache,
} from '../../../test/support/cached-files';
import { expungeInbox } from '../../../test/support/greenmail-expunge';
import { memoryPlatform } from '../../../test/support/memory-platform';
import { recordingShare } from '../../../test/support/recording-share';
import {
  runTappedInProcessCore,
  type TappedCore,
} from '../../../test/support/tapped-in-process-core';
import type {
  AttachmentOpener,
  OpenableAttachment,
} from '../../features/thread/attachment-opening';
import { ExpoAttachmentCache } from '../attachment-cache';
import { createAttachmentOpener, type ShareFile } from '../attachment-opener';

const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), randomBytes(50_000)]);
const LARGE = Buffer.alloc(3_000_000, 7);
const TOO_LARGE = 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 25 MB).';
const MISSING = 'Príloha už na serveri nie je. Správa bola asi zmazaná.';

jest.setTimeout(60_000);

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

const openableOf = (attachments: readonly AttachmentMeta[]): OpenableAttachment => {
  const [attachment] = attachments;
  expect(attachment).toBeDefined();
  return {
    id: attachment?.id ?? AttachmentIdSchema.parse('att_missing'),
    filename: attachment?.filename ?? null,
    contentType: attachment?.contentType ?? 'application/octet-stream',
    size: attachment?.size ?? 0,
  };
};

const carriedContent = (messages: readonly FromCore[]): boolean =>
  messages.some(
    (message) =>
      message.type === 'invoke.result' &&
      message.result.ok &&
      typeof message.result.data === 'object' &&
      message.result.data !== null &&
      'contentBase64' in message.result.data,
  );

const invokeErrors = (messages: readonly FromCore[]): string[] =>
  messages.flatMap((message) =>
    message.type === 'invoke.result' && !message.result.ok ? [message.result.error.code] : [],
  );

const openerOver = (
  core: TappedCore,
  share: ShareFile = recordingShare().share,
  maxBytes?: number,
): AttachmentOpener =>
  createAttachmentOpener({
    bridge: core.connection.bridge,
    cache: new ExpoAttachmentCache(),
    share,
    maxBytes,
  });

const pdfMail = {
  subject: 'Zmluva',
  text: 'Posielam zmluvu.',
  attachments: [{ filename: 'zmluva.pdf', content: PDF, contentType: 'application/pdf' }],
};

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
    const opener = openerOver(core, recorder.share);

    await opener.open(attachment);

    const file = new File(attachmentCacheRoot(), attachment.id, 'zmluva.pdf');
    expect(recorder.shared).toEqual([{ uri: file.uri, contentType: 'application/pdf' }]);
    expect(Buffer.from(await file.bytes()).equals(PDF)).toBe(true);
  });

  it('refuses attachments over 25 MB', async () => {
    const core = runTappedInProcessCore(memoryPlatform(NO_DEV_TRUST), memoryDatabase);
    cleanups.push(() => core.connection.shutdown());
    await core.connection.ready;
    const recorder = recordingShare();
    const opener = openerOver(core, recorder.share);

    await expect(
      opener.open({
        id: AttachmentIdSchema.parse('att_video'),
        filename: 'video.mov',
        contentType: 'video/quicktime',
        size: 26_000_000,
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
    const opener = openerOver(core, recorder.share, 1_000_000);

    await expect(
      opener.open({ ...openableOf(core.message.attachments), size: 10 }),
    ).rejects.toMatchObject({
      code: 'validation_failed',
      message: 'Príloha je príliš veľká na otvorenie v telefóne (viac ako 1 MB).',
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
    const opener = openerOver(core, recorder.share);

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
    const opener = openerOver(core, recorder.share);

    await opener.open({ ...attachment, filename: '../../evil.sh' });

    const file = new File(attachmentCacheRoot(), attachment.id, 'evil.sh');
    expect(recorder.shared).toEqual([{ uri: file.uri, contentType: 'application/pdf' }]);
    expect(filesInCache()).toEqual([file.uri]);
  });

  it('removes the file when sharing fails', async () => {
    const core = await startAttachmentCore(pdfMail, cleanups);
    const opener = openerOver(core, recordingShare([new Error('share sheet failed')]).share);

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
