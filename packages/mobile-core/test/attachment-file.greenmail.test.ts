import { randomBytes } from 'node:crypto';
import { routeNodeSocketsToShims } from '@relay/react-native-node/testing';
import { AttachmentIdSchema } from '@relay/shared/domain';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { MobileRequest } from '../src/protocol/mobile-request';
import {
  type AttachmentFileFixture,
  startAttachmentFileFixture,
} from './support/attachment-file-fixture';
import { startCoreHostHarness } from './support/core-host-harness';

const TWENTY_MB = 20_000_000;
const SLICED = 57 * 32_769;

const pdfMail = (subject: string, content: Buffer, filename = 'zmluva.pdf') => ({
  subject,
  text: 'Posielam prílohu.',
  attachments: [{ filename, content, contentType: 'application/pdf' }],
});

describe('attachment.file against GreenMail', () => {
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

  it('writes a 20 MB attachment to the cache in chunks', { timeout: 240_000 }, async () => {
    const fixture = await start();
    const content = randomBytes(TWENTY_MB);
    const attachment = await fixture.receive(pdfMail('Veľká zmluva', content));

    const result = await fixture.open(attachment.id, 'open-twenty-mb');

    expect(result).toEqual({
      ok: true,
      data: {
        status: 'written',
        relativePath: 'open-twenty-mb/zmluva.pdf',
        filename: 'zmluva.pdf',
        contentType: 'application/pdf',
        size: TWENTY_MB,
      },
    });
    expect(fixture.bytesAt('open-twenty-mb/zmluva.pdf').equals(content)).toBe(true);
    expect(fixture.files.appends.length).toBeGreaterThan(100);
    expect(
      Math.max(...fixture.files.appends.map((append) => append.byteLength)),
    ).toBeLessThanOrEqual(65_536);
    expect(Math.max(...fixture.harness.results.map((posted) => posted.bytes))).toBeLessThanOrEqual(
      4_096,
    );
  });

  it('writes a sliced buffer exactly', { timeout: 120_000 }, async () => {
    const fixture = await start();
    const content = randomBytes(SLICED);
    const attachment = await fixture.receive(pdfMail('Rozdelená zmluva', content));

    const result = await fixture.open(attachment.id, 'open-sliced');

    expect(result).toMatchObject({ ok: true, data: { size: SLICED } });
    expect(fixture.files.appends.at(-1)?.byteLength).toBe(57);
    expect(fixture.files.appends.some((append) => append.bufferLength > append.byteLength)).toBe(
      true,
    );
    expect(fixture.bytesAt('open-sliced/zmluva.pdf').equals(content)).toBe(true);
  });

  it('writes a zero-byte attachment', { timeout: 60_000 }, async () => {
    const fixture = await start();
    const attachment = await fixture.receive(pdfMail('Prázdna zmluva', Buffer.alloc(0)));

    const result = await fixture.open(attachment.id, 'open-empty');

    expect(result).toEqual({
      ok: true,
      data: {
        status: 'written',
        relativePath: 'open-empty/zmluva.pdf',
        filename: 'zmluva.pdf',
        contentType: 'application/pdf',
        size: 0,
      },
    });
    expect(fixture.bytesAt('open-empty/zmluva.pdf').byteLength).toBe(0);
    expect(fixture.filesUnderRoot()).toEqual(['open-empty/zmluva.pdf']);
  });

  it('refuses an attachment over maxBytes and leaves no file', { timeout: 60_000 }, async () => {
    const fixture = await start();
    const attachment = await fixture.receive(pdfMail('Väčšia zmluva', randomBytes(200_000)));

    const result = await fixture.open(attachment.id, 'open-too-large', 100_000);

    expect(result).toEqual({
      ok: true,
      data: { status: 'too_large', limitBytes: 100_000, scope: 'content' },
    });
    expect(fixture.filesUnderRoot()).toEqual([]);
  });

  it('removes the partial file when a chunk write fails', { timeout: 60_000 }, async () => {
    const fixture = await start();
    const attachment = await fixture.receive(pdfMail('Zmluva na disk', randomBytes(500_000)));
    fixture.files.hooks.failAppend = (index) => index === 2;

    const result = await fixture.open(attachment.id, 'open-write-fails');

    expect(result).toMatchObject({ ok: false, error: { code: 'internal' } });
    expect(fixture.files.appends).toHaveLength(3);
    expect(fixture.filesUnderRoot()).toEqual([]);
  });

  it('writes the exact bytes after a disconnect mid-download', { timeout: 120_000 }, async () => {
    const fixture = await start();
    const content = randomBytes(1_000_000);
    const attachment = await fixture.receive(pdfMail('Prerušená zmluva', content));
    const dropped: number[] = [];
    fixture.files.hooks.afterAppend = (index) => {
      if (index === 3) {
        dropped.push(fixture.dropConnections());
      }
    };

    const first = await fixture.open(attachment.id, 'open-dropped');
    const afterDrop = fixture.filesUnderRoot();
    fixture.files.hooks.afterAppend = undefined;
    const second = await fixture.open(attachment.id, 'open-again');

    expect(dropped).toHaveLength(1);
    expect(dropped[0]).toBeGreaterThan(0);
    expect(first).toMatchObject({ ok: false, error: { code: 'internal' } });
    expect(afterDrop).toEqual([]);
    expect(second).toMatchObject({ ok: true, data: { relativePath: 'open-again/zmluva.pdf' } });
    expect(fixture.bytesAt('open-again/zmluva.pdf').equals(content)).toBe(true);
  });

  it('gives concurrent opens their own files', { timeout: 120_000 }, async () => {
    const fixture = await start();
    const content = randomBytes(600_000);
    const attachment = await fixture.receive(pdfMail('Dvakrát otvorená zmluva', content));

    const [first, second] = await Promise.all([
      fixture.open(attachment.id, 'open-concurrent-a'),
      fixture.open(attachment.id, 'open-concurrent-b'),
    ]);

    expect(first).toMatchObject({
      ok: true,
      data: { relativePath: 'open-concurrent-a/zmluva.pdf' },
    });
    expect(second).toMatchObject({
      ok: true,
      data: { relativePath: 'open-concurrent-b/zmluva.pdf' },
    });
    expect(fixture.bytesAt('open-concurrent-a/zmluva.pdf').equals(content)).toBe(true);
    expect(fixture.bytesAt('open-concurrent-b/zmluva.pdf').equals(content)).toBe(true);
  });

  it('keeps a hostile filename inside the folder', { timeout: 60_000 }, async () => {
    const fixture = await start();
    const content = randomBytes(10_000);
    const attachment = await fixture.receive(pdfMail('Zlý názov', content, '../../evil.sh'));

    const result = await fixture.open(attachment.id, 'open-hostile');

    expect(result).toMatchObject({
      ok: true,
      data: { relativePath: 'open-hostile/evil.sh', filename: 'evil.sh' },
    });
    expect(fixture.filesUnderRoot()).toEqual(['open-hostile/evil.sh']);
    expect(fixture.bytesAt('open-hostile/evil.sh').equals(content)).toBe(true);
  });

  it('refuses a folder that is not a nonce', { timeout: 60_000 }, async () => {
    const fixture = await start();
    const attachment = await fixture.receive(pdfMail('Zlý priečinok', randomBytes(1_000)));

    const result = await fixture.open(attachment.id, '../x');

    expect(result).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(fixture.files.appends).toEqual([]);
    expect(fixture.filesUnderRoot()).toEqual([]);
  });

  it('answers not_implemented without native file support', async () => {
    const harness = startCoreHostHarness();
    cleanups.push(() => harness.close());
    await harness.connection.ready;
    const request: MobileRequest = {
      kind: 'attachment.file',
      attachmentId: AttachmentIdSchema.parse('att_any'),
      maxBytes: 1_000,
      folder: 'open-native',
    };

    const result = await harness.connection.request(request);
    const sweep = await harness.connection.request({ kind: 'attachment.sweep' });

    expect(result).toMatchObject({ ok: false, error: { code: 'not_implemented' } });
    expect(sweep).toMatchObject({ ok: false, error: { code: 'not_implemented' } });
  });
});
