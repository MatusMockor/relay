import { attachmentReadLimit } from '@relay/engine';
import { routeNodeSocketsToShims } from '@relay/react-native-node/testing';
import { mayFitWhenDecoded } from '@relay/shared/domain';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { MOBILE_SOURCE_FALLBACK_MAX_BYTES } from '../src/core/mobile-core-input';
import {
  type AttachmentFileFixture,
  startAttachmentFileFixture,
} from './support/attachment-file-fixture';

const OVER_SOURCE_CAP_BYTES = 6_000_000;
const OVER_CONTENT_CAP_BYTES = 4_500_000;
const UNDER_CAP_BYTES = 3_000_000;

const unmatchedMail = (subject: string, bytes: number) => ({
  subject,
  text: 'V prílohe je stránka, ktorá sa číta zo zdroja správy.',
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

describe('attachment.file through the source fallback against GreenMail', () => {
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
    'refuses an unmatched attachment whose message is over the source cap',
    { timeout: 120_000 },
    async () => {
      const fixture = await start();
      const attachment = await fixture.receive(
        unmatchedMail('Veľká stránka', OVER_SOURCE_CAP_BYTES),
      );

      const result = await fixture.open(attachment.id, 'open-fallback-over');

      expect(mayFitWhenDecoded(attachment.size, MOBILE_SOURCE_FALLBACK_MAX_BYTES)).toBe(true);
      expect(result).toEqual({
        ok: true,
        data: {
          status: 'too_large',
          limitBytes: attachmentReadLimit(MOBILE_SOURCE_FALLBACK_MAX_BYTES).maxSourceBytes,
          scope: 'source',
        },
      });
      expect(fixture.filesUnderRoot()).toEqual([]);
    },
  );

  it(
    'refuses an unmatched attachment whose decoded content is over the cap',
    { timeout: 120_000 },
    async () => {
      const fixture = await start();
      const attachment = await fixture.receive(
        unmatchedMail('Väčšia stránka', OVER_CONTENT_CAP_BYTES),
      );

      const result = await fixture.open(attachment.id, 'open-fallback-content');

      expect(result).toEqual({
        ok: true,
        data: {
          status: 'too_large',
          limitBytes: MOBILE_SOURCE_FALLBACK_MAX_BYTES,
          scope: 'content',
        },
      });
      expect(fixture.filesUnderRoot()).toEqual([]);
    },
  );

  it('opens an unmatched attachment under the mobile cap', { timeout: 120_000 }, async () => {
    const fixture = await start();
    const attachment = await fixture.receive(unmatchedMail('Menšia stránka', UNDER_CAP_BYTES));

    const result = await fixture.open(attachment.id, 'open-fallback-under');

    expect(result).toEqual({
      ok: true,
      data: {
        status: 'written',
        relativePath: 'open-fallback-under/stranka.html',
        filename: 'stranka.html',
        contentType: 'text/x-amp-html',
        size: UNDER_CAP_BYTES,
      },
    });
    expect(
      fixture
        .bytesAt('open-fallback-under/stranka.html')
        .equals(Buffer.alloc(UNDER_CAP_BYTES, 'a')),
    ).toBe(true);
  });
});
