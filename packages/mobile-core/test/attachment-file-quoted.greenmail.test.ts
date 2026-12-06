import { routeNodeSocketsToShims } from '@relay/react-native-node/testing';
import { mayFitWhenDecoded, SMALLEST_DECODED_SHARE } from '@relay/shared/domain';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  type AttachmentFileFixture,
  startAttachmentFileFixture,
} from './support/attachment-file-fixture';

const ESCAPED_BYTES = 300_000;
const ESCAPED_LIMIT = 500_000;
const PLAIN_BYTES = 1_200_000;
const PLAIN_LIMIT = 1_000_000;
const BASE64_SHARE = 0.7;

const quotedMail = (subject: string, content: Buffer) => ({
  subject,
  text: 'Posielam prílohu v quoted-printable.',
  attachments: [
    {
      filename: 'data.bin',
      content,
      contentType: 'application/octet-stream',
      contentTransferEncoding: 'quoted-printable' as const,
    },
  ],
});

const appendedBytes = (fixture: AttachmentFileFixture): number =>
  fixture.files.appends.reduce((total, append) => total + append.byteLength, 0);

describe('attachment.file with quoted-printable parts against GreenMail', () => {
  const cleanups: (() => Promise<void>)[] = [];
  let restoreSockets: () => void = () => undefined;

  beforeAll(() => {
    restoreSockets = routeNodeSocketsToShims();
  });

  afterAll(() => {
    restoreSockets();
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const start = async (): Promise<AttachmentFileFixture> => {
    const fixture = await startAttachmentFileFixture();
    cleanups.push(() => fixture.close());
    return fixture;
  };

  it(
    'opens a part whose encoded size is three times its decoded size',
    { timeout: 120_000 },
    async () => {
      const fixture = await start();
      const content = Buffer.alloc(ESCAPED_BYTES, 0xff);
      const attachment = await fixture.receive(quotedMail('Zakódované dáta', content));

      const result = await fixture.open(attachment.id, 'open-quoted-escaped', ESCAPED_LIMIT);

      expect(attachment.size * BASE64_SHARE).toBeGreaterThan(ESCAPED_LIMIT);
      expect(mayFitWhenDecoded(attachment.size, ESCAPED_LIMIT)).toBe(true);
      expect(result).toMatchObject({ ok: true, data: { status: 'written', size: ESCAPED_BYTES } });
      expect(fixture.bytesAt('open-quoted-escaped/data.bin').equals(content)).toBe(true);
    },
  );

  it(
    'refuses a part while decoding once it passes the limit the preflight let through',
    { timeout: 120_000 },
    async () => {
      const fixture = await start();
      const attachment = await fixture.receive(
        quotedMail('Dlhé dáta', Buffer.alloc(PLAIN_BYTES, 'a')),
      );

      const result = await fixture.open(attachment.id, 'open-quoted-plain', PLAIN_LIMIT);

      expect(attachment.size * SMALLEST_DECODED_SHARE).toBeLessThan(PLAIN_LIMIT);
      expect(result).toEqual({
        ok: true,
        data: { status: 'too_large', limitBytes: PLAIN_LIMIT, scope: 'content' },
      });
      expect(appendedBytes(fixture)).toBeLessThanOrEqual(PLAIN_LIMIT);
      expect(fixture.filesUnderRoot()).toEqual([]);
    },
  );
});
