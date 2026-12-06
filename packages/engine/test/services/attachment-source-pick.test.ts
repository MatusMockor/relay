import { describe, expect, it } from 'vitest';
import { AttachmentAmbiguousError } from '../../src';
import {
  logo,
  pdf,
  readPart,
  setupParts,
  type StoredOverrides,
} from '../support/attachment-part-setup';
import { HeaderAttachmentExtractor } from '../support/mail/header-attachment-extractor';

const encoder = new TextEncoder();
const REMOTE: StoredOverrides = { bodyState: 'remote' };
const IDENTIFIED = [logo('FIRST', 'logo-a@mail.test'), logo('SECOND', 'logo-b@mail.test')];

describe('source fallback part pick', () => {
  it('refuses a reordered namesake of remote metadata whose source has no content ids', async () => {
    const extractor = new HeaderAttachmentExtractor();
    const context = await setupParts(
      [logo('SECOND'), logo('FIRST')],
      REMOTE,
      IDENTIFIED,
      extractor,
    );
    context.server.parts.arrange = () => [];

    const first = readPart(context, 0);
    const second = readPart(context, 1);

    await expect(first).rejects.toBeInstanceOf(AttachmentAmbiguousError);
    await expect(second).rejects.toBeInstanceOf(AttachmentAmbiguousError);
    expect(context.server.fetchedMessages).toHaveLength(2);
    expect(extractor.extracted).toEqual([]);
  });

  it('reads aligned namesakes by position when the metadata came from the source', async () => {
    const context = await setupParts([logo('FIRST'), logo('SECOND')], {}, IDENTIFIED);
    context.server.parts.arrange = () => [];

    const first = await readPart(context, 0);
    const second = await readPart(context, 1);

    expect(first.content).toEqual(encoder.encode('FIRST'));
    expect(second.content).toEqual(encoder.encode('SECOND'));
  });

  it('picks a reordered remote namesake by its verified content id', async () => {
    const context = await setupParts(
      [logo('SECOND', '<logo-b@mail.test>'), logo('FIRST', '<logo-a@mail.test>')],
      REMOTE,
      IDENTIFIED,
    );
    context.server.parts.arrange = () => [];

    const first = await readPart(context, 0);
    const second = await readPart(context, 1);

    expect(first.content).toEqual(encoder.encode('FIRST'));
    expect(second.content).toEqual(encoder.encode('SECOND'));
  });

  it('picks a remote attachment whose name and type are unique on both sides', async () => {
    const context = await setupParts([logo('LOGO'), pdf('PDF')], REMOTE, [pdf('PDF'), logo('X')]);
    context.server.parts.arrange = () => [];

    const found = await readPart(context, 0);

    expect(found.content).toEqual(encoder.encode('PDF'));
  });
});
