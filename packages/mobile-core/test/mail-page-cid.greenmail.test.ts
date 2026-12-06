import { encodeBase64 } from '@relay/local-runtime';
import { createTestLogger } from '@relay/local-runtime/testing';
import { AttachmentIdSchema } from '@relay/shared/domain';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { describe, expect, it } from 'vitest';
import { CidImageLoader } from '../src/mail/cid-image-loader';
import {
  bytesPart,
  cidTags,
  logoPart,
  partOf,
  PNG,
  PNG_BASE64,
  vectorPart,
} from './support/cid-parts';
import { pageRequest, readyPage } from './support/mail-page-fixture';
import { mailPageSuite } from './support/mail-page-suite';

describe('mail.page cid images against GreenMail', () => {
  const suite = mailPageSuite();

  it('inlines cid images from the message', async () => {
    const fixture = await suite.start();
    const message = await fixture.receive({
      subject: 'Logo',
      text: 'Logo',
      html: '<p>Naše logo</p><img src="cid:logo@relay" alt="logo">',
      attachments: [logoPart],
    });
    const request = pageRequest(message);

    const result = await fixture.page(request);

    expect(request.inlineParts).toHaveLength(1);
    expect(result).toMatchObject({ ok: true, data: { status: 'ready', skippedImages: 0 } });
    expect(readyPage(result)).toContain(`data:image/png;base64,${PNG_BASE64}`);
  });

  it('skips an svg cid image and a missing part', async () => {
    const fixture = await suite.start();
    const message = await fixture.receive({
      subject: 'Obrázky',
      text: 'Obrázky',
      html: [
        '<img src="cid:logo@relay" alt="logo">',
        '<img src="cid:vector@relay" alt="vector">',
        '<img src="cid:missing@relay" alt="missing">',
      ].join(''),
      attachments: [logoPart, vectorPart],
    });

    const result = await fixture.page(pageRequest(message));

    expect(result).toMatchObject({
      ok: true,
      data: { status: 'ready', skippedImages: 2, incomplete: false },
    });
    expect(readyPage(result)).toContain('data:image/png;base64,');
    expect(readyPage(result)).not.toContain('data:image/svg+xml;base64');
  });

  it('skips a cid part whose payload exceeds its advertised size', async () => {
    const fixture = await suite.start();
    const message = await fixture.receive({
      subject: 'Veľký obrázok',
      text: 'Veľký obrázok',
      html: '<p>Fotka</p><img src="cid:big@relay" alt="big">',
      attachments: [bytesPart('big@relay', 1_500_000, 'image/png')],
    });

    const result = await fixture.page(pageRequest(message));

    expect(result).toMatchObject({
      ok: true,
      data: { status: 'ready', skippedImages: 1, incomplete: false },
    });
    expect(readyPage(result)).not.toContain('data:image/png');
    expect(fixture.attachmentReads).toHaveLength(1);
  });

  it('inlines cid images read by section', async () => {
    const fixture = await suite.start();
    const message = await fixture.receive({
      subject: 'Logo a veľká príloha',
      text: 'Logo a veľká príloha',
      html: '<p>Naše logo</p><img src="cid:big@relay" alt="logo">',
      attachments: [
        bytesPart('big@relay', 900_000, 'image/png'),
        {
          filename: 'sken.pdf',
          content: Buffer.alloc(5_000_000, 7),
          contentType: 'application/pdf',
        },
      ],
    });

    const result = await fixture.page(pageRequest(message));

    expect(result).toMatchObject({
      ok: true,
      data: { status: 'ready', skippedImages: 0, incomplete: false },
    });
    const png = Buffer.alloc(900_000, 7).toString('base64');
    expect(readyPage(result)).toContain(`data:image/png;base64,${png}`);
  });

  it('keeps the page and marks it incomplete when a cid part cannot be read while offline', async () => {
    const fixture = await suite.start();
    const message = await fixture.receive({
      subject: 'Logo bez siete',
      text: 'Logo bez siete',
      html: '<p>Naše logo</p><img src="cid:logo@relay" alt="logo">',
      attachments: [logoPart],
    });
    const reconnect = await fixture.makeServerUnreachable();

    const offline = await fixture.page(pageRequest(message));
    await reconnect();
    const online = await fixture.page(pageRequest(message));

    expect(offline).toMatchObject({
      ok: true,
      data: { status: 'ready', skippedImages: 1, incomplete: true },
    });
    expect(online).toMatchObject({
      ok: true,
      data: { status: 'ready', skippedImages: 0, incomplete: false },
    });
  });

  it('keeps a page complete when its cid parts are missing or refused', async () => {
    const fixture = await suite.start();
    const ids = ['a@relay', 'b@relay'];
    const message = await fixture.receive({
      subject: 'Veľké fotky',
      text: 'Veľké fotky',
      html: `<p>Fotky</p>${cidTags([...ids, 'missing@relay'])}`,
      attachments: ids.map((id) => bytesPart(id, 2_000_000, 'image/jpeg')),
    });

    const result = await fixture.page(pageRequest(message));

    expect(result).toMatchObject({
      ok: true,
      data: { status: 'ready', skippedImages: 3, incomplete: false },
    });
  });

  it('reads only the parts the page references, once each', async () => {
    const fixture = await suite.start();
    const message = await fixture.receive({
      subject: 'Logo a príloha',
      text: 'Logo a príloha',
      html: '<p>Naše logo</p><img src="cid:logo@relay" alt="logo">',
      attachments: [logoPart, bytesPart('photo@relay', 1_000, 'image/jpeg')],
    });
    const logo = partOf(message, 'logo@relay');
    const request = {
      ...pageRequest(message),
      inlineParts: [...pageRequest(message).inlineParts, logo],
    };

    const result = await fixture.page(request);

    expect(request.inlineParts).toHaveLength(3);
    expect(result).toMatchObject({ ok: true, data: { status: 'ready', skippedImages: 0 } });
    expect(fixture.attachmentReads).toEqual([logo.attachmentId]);
  });

  it('counts every read attempt toward the image cap', async () => {
    const fixture = await suite.start();
    const ids = Array.from({ length: 12 }, (_, index) => `chyba${String(index)}@relay`);
    const message = await fixture.receive({
      subject: 'Chýbajúce obrázky',
      text: 'Chýbajúce obrázky',
      html: `<p>Obrázky</p>${cidTags(ids)}`,
    });
    const inlineParts = ids.map((contentId, index) => ({
      attachmentId: AttachmentIdSchema.parse(`missing-${String(index)}`),
      contentId,
      contentType: 'image/png',
    }));

    const result = await fixture.page({ ...pageRequest(message), inlineParts });

    expect(result).toMatchObject({ ok: true, data: { status: 'ready', skippedImages: 12 } });
    expect(fixture.attachmentReads).toHaveLength(10);
  });

  it('reads every referenced part when each one is over its own limit', async () => {
    const fixture = await suite.start();
    const ids = ['a@relay', 'b@relay', 'c@relay'];
    const message = await fixture.receive({
      subject: 'Obrovské fotky',
      text: 'Obrovské fotky',
      html: `<p>Fotky</p>${cidTags(ids)}`,
      attachments: ids.map((id) => bytesPart(id, 3_300_000, 'image/jpeg')),
    });

    const result = await fixture.page(pageRequest(message));

    expect(result).toMatchObject({
      ok: true,
      data: { status: 'ready', skippedImages: 3, incomplete: false },
    });
    expect(fixture.attachmentReads).toHaveLength(3);
  });

  it('builds the data url from the content type the core stored', async () => {
    const fixture = await suite.start();
    const message = await fixture.receive({
      subject: 'Typy obrázkov',
      text: 'Typy obrázkov',
      html: cidTags(['logo@relay', 'vector@relay']),
      attachments: [logoPart, vectorPart],
    });
    const inlineParts = [
      { ...partOf(message, 'logo@relay'), contentType: 'IMAGE/PNG; name="logo.png"' },
      { ...partOf(message, 'vector@relay'), contentType: 'image/png' },
    ];

    const result = await fixture.page({ ...pageRequest(message), inlineParts });

    expect(result).toMatchObject({ ok: true, data: { status: 'ready', skippedImages: 1 } });
    expect(readyPage(result)).toContain(`data:image/png;base64,${PNG_BASE64}`);
    expect(readyPage(result)).not.toContain('data:image/svg');
    expect(fixture.attachmentReads).toHaveLength(2);
  });

  it('encodes only images the core accepted within the caps', async () => {
    const fixture = await suite.start();
    const message = await fixture.receive({
      subject: 'Kódovanie',
      text: 'Kódovanie',
      html: cidTags(['logo@relay', 'big@relay']),
      attachments: [logoPart, bytesPart('big@relay', 1_500_000, 'image/png')],
    });
    const encoded: number[] = [];
    const loader = new CidImageLoader({
      attachments: fixture.core.services.attachments,
      encodeBase64: (bytes) => {
        encoded.push(bytes.byteLength);
        return encodeBase64(bytes);
      },
      logger: createTestLogger().logger,
    });

    const { images } = await loader.load(
      LOCAL_USER_ID,
      [partOf(message, 'big@relay'), partOf(message, 'logo@relay')],
      new Set(['logo@relay', 'big@relay']),
    );

    expect(encoded).toEqual([PNG.byteLength]);
    expect([...images.keys()]).toEqual(['logo@relay']);
    expect(fixture.attachmentReads).toHaveLength(2);
  });
});
