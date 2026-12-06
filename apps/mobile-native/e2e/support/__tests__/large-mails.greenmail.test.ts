import { readFileSync } from 'node:fs';
import { waitFor } from '@testing-library/react-native';
import { type Cleanups, startAttachmentCoreFor } from '../../../test/support/attachment-core';
import { openableOf, openerOver } from '../../../test/support/attachment-opening';
import { createGreenMailMailbox } from '../../../test/support/greenmail-mailbox';
import { recordingShare } from '../../../test/support/recording-share';
import { htmlChunks, MIN_CONTENT_BYTES, pdfChunks } from '../large-content';
import {
  deliverLargeAttachmentMail,
  deliverLargeMails,
  deliverUnmatchedAttachmentMail,
  LARGE_ATTACHMENT_NAME,
  type MailUser,
  UNMATCHED_NAME,
  UNMATCHED_TYPE,
} from '../large-mails';

const OVER_LIVE_SOURCE_CAP = 1_200_000;
const FILE_SCHEME = 'file://';

jest.setTimeout(60_000);

const seededMailbox = async (cleanups: Cleanups, deliver: (user: MailUser) => Promise<void>) => {
  const mailbox = await createGreenMailMailbox();
  cleanups.push(() => mailbox.remove());
  await deliver(mailbox);
  return mailbox;
};

const sharedBytes = (uri: string | undefined): Buffer =>
  readFileSync(decodeURIComponent((uri ?? '').slice(FILE_SCHEME.length)));

describe('large e2e mails', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('builds a PDF of exactly the requested size', () => {
    const pdf = Buffer.concat([...pdfChunks(OVER_LIVE_SOURCE_CAP)]);
    const trailer = pdf.subarray(-200).toString('latin1');
    const xrefAt = Number(/startxref\n(\d+)\n%%EOF/.exec(trailer)?.[1]);

    expect(pdf.length).toBe(OVER_LIVE_SOURCE_CAP);
    expect(pdf.subarray(0, 9).toString('latin1')).toBe('%PDF-1.4\n');
    expect(pdf.subarray(xrefAt, xrefAt + 5).toString('latin1')).toBe('xref\n');
  });

  it('delivers a large PDF that opens by its MIME section', async () => {
    const mailbox = await seededMailbox(cleanups, (user) =>
      deliverLargeAttachmentMail(user, OVER_LIVE_SOURCE_CAP),
    );
    const core = await startAttachmentCoreFor(mailbox, cleanups);
    const recorder = recordingShare();

    await openerOver(core, { share: recorder.share }).open(
      openableOf(core.message.attachments, LARGE_ATTACHMENT_NAME),
    );

    expect(recorder.shared[0]?.contentType).toBe('application/pdf');
    expect(
      sharedBytes(recorder.shared[0]?.uri).equals(
        Buffer.concat([...pdfChunks(OVER_LIVE_SOURCE_CAP)]),
      ),
    ).toBe(true);
  });

  it('delivers an attachment that the part pick skips and the source read opens', async () => {
    const mailbox = await seededMailbox(cleanups, (user) =>
      deliverUnmatchedAttachmentMail(user, OVER_LIVE_SOURCE_CAP),
    );
    const core = await startAttachmentCoreFor(mailbox, cleanups);
    const recorder = recordingShare();

    await openerOver(core, { share: recorder.share }).open(
      openableOf(core.message.attachments, UNMATCHED_NAME),
    );

    expect(core.message.attachments).toMatchObject([
      { filename: UNMATCHED_NAME, contentType: UNMATCHED_TYPE, inline: false },
    ]);
    expect(recorder.shared[0]?.contentType).toBe(UNMATCHED_TYPE);
    expect(
      sharedBytes(recorder.shared[0]?.uri).equals(
        Buffer.concat([...htmlChunks(OVER_LIVE_SOURCE_CAP)]),
      ),
    ).toBe(true);
  });

  it('delivers numbered mails with an attachment each', async () => {
    const mailbox = await seededMailbox(cleanups, (user) => deliverLargeMails(user, 2, 8_192));
    const core = await startAttachmentCoreFor(mailbox, cleanups);

    await waitFor(
      async () => {
        const { items } = await core.client.listThreads({ view: 'inbox' });
        expect(items.map((thread) => thread.subject).sort()).toEqual([
          'Veľká správa 001',
          'Veľká správa 002',
        ]);
      },
      { timeout: 20_000, interval: 200 },
    );
  });

  it('clamps an undersized attachment to the smallest valid PDF', async () => {
    const mailbox = await seededMailbox(cleanups, (user) => deliverLargeAttachmentMail(user, 100));
    const core = await startAttachmentCoreFor(mailbox, cleanups);
    const recorder = recordingShare();

    await openerOver(core, { share: recorder.share }).open(
      openableOf(core.message.attachments, LARGE_ATTACHMENT_NAME),
    );

    const shared = sharedBytes(recorder.shared[0]?.uri);
    expect(shared.length).toBe(MIN_CONTENT_BYTES);
    expect(shared.equals(Buffer.concat([...pdfChunks(MIN_CONTENT_BYTES)]))).toBe(true);
  });
});
