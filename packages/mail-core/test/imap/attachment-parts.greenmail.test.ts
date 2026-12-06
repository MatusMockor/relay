import {
  type AttachmentPartRead,
  pickAttachmentPart,
  type RemoteAttachmentPart,
  type RemoteAttachmentParts,
} from '@relay/engine';
import type { AttachmentId } from '@relay/shared/domain';
import type { ImapFlow } from 'imapflow';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MailparserMessageParser } from '../../src';
import {
  attachmentLeaf,
  base64Lines,
  PARTS_MESSAGE_ID,
  partsFixture,
  randomContent,
  singleAttachment,
  WINDOWS_1250_CSV,
} from '../support/attachment-part-mail';
import { FixedClock } from '../support/infrastructure';
import { createProviderHarness, type ProviderHarness } from '../support/provider-harness';
import { type RecordingSink, recordingSink } from '../support/recording-sink';
import { MOBILE_LIKE_LIMITS } from '../support/scripted-limits';

const parser = new MailparserMessageParser(new FixedClock(new Date('2026-11-15T10:00:00Z')));

const shape = (part: {
  filename: string | null;
  contentType: string;
  contentId: string | null;
}) => ({
  filename: part.filename,
  contentType: part.contentType,
  contentId: part.contentId,
});

const reportMeta = {
  id: 'att_report' as AttachmentId,
  filename: 'report.pdf',
  contentType: 'application/pdf',
  size: 0,
  contentId: null,
  inline: false,
};

describe('ImapMailProvider attachment parts against GreenMail', () => {
  let harness: ProviderHarness;
  let admin: ImapFlow;
  let uidValidity: number;

  beforeEach(async () => {
    harness = await createProviderHarness(MOBILE_LIKE_LIMITS);
    admin = await harness.admin();
    uidValidity = (await harness.provider.status('INBOX')).uidValidity;
  });

  afterEach(async () => {
    await harness.dispose();
  });

  const append = async (source: Buffer): Promise<number> => {
    const appended = await admin.append('INBOX', source);
    expect(appended).not.toBe(false);
    return appended === false ? 0 : (appended.uid ?? 0);
  };

  const listing = async (uid: number): Promise<RemoteAttachmentParts> => {
    const listed = await harness.provider.fetchAttachmentParts('INBOX', uid, { uidValidity });
    expect(listed).not.toBeNull();
    return listed ?? { messageIdHeader: null, parts: [] };
  };

  const read = (
    uid: number,
    section: string,
    maxBytes: number,
    sink: RecordingSink,
  ): Promise<AttachmentPartRead | null> =>
    harness.provider.readAttachmentPart(
      'INBOX',
      uid,
      { uidValidity, section, maxBytes },
      sink.sink,
    );

  const singlePart = async (encoding: string, body: string): Promise<number> =>
    append(
      singleAttachment(
        harness.user.email,
        attachmentLeaf('application/octet-stream', 'data.bin', encoding, body),
      ),
    );

  it('lists attachment parts with sections', async () => {
    const fixture = partsFixture(harness.user.email);
    const uid = await append(fixture.source);

    const listed = await listing(uid);
    const parsed = await parser.parse(new Uint8Array(fixture.source));

    expect(listed.messageIdHeader).toBe(PARTS_MESSAGE_ID);
    expect(listed.parts.map((part) => [part.section, part.position, part.inlineText])).toEqual([
      ['1', -1, true],
      ['2', 0, false],
      ['3', 1, false],
      ['4.1', -1, true],
      ['4.2', 2, false],
      ['5.1', 3, false],
      ['5.2', 4, false],
    ]);
    const attachments = listed.parts
      .filter((part) => part.position >= 0)
      .sort((left, right) => left.position - right.position);
    expect(attachments.map(shape)).toEqual(parsed.attachments.map(shape));
    expect(listed.parts.find((part) => part.section === '4.2')?.contentId).toBe('logo@relay');
  });

  it('reads a part decoded in chunks', async () => {
    const fixture = partsFixture(harness.user.email);
    const uid = await append(fixture.source);
    const sink = recordingSink();

    const result = await read(uid, '2', 1_000_000, sink);

    expect(result).toEqual({ kind: 'read', bytes: fixture.pdf.byteLength });
    expect(sink.content()).toEqual(fixture.pdf);
    expect(sink.chunks.length).toBeGreaterThan(1);
  });

  it('reads an empty attachment whose first chunk is an empty literal', async () => {
    const uid = await singlePart('base64', '');
    const sink = recordingSink();

    const result = await read(uid, '2', 1_000_000, sink);

    expect(result).toEqual({ kind: 'read', bytes: 0 });
    expect(sink.received()).toBe(0);
  });

  it('keeps a quoted-printable attachment byte-exact', async () => {
    const uid = await append(partsFixture(harness.user.email).source);
    const sink = recordingSink();

    const result = await read(uid, '3', 1_000_000, sink);

    expect(result).toEqual({ kind: 'read', bytes: WINDOWS_1250_CSV.byteLength });
    expect(sink.content()).toEqual(WINDOWS_1250_CSV);
  });

  it('reads each same-named part by its position', async () => {
    const fixture = partsFixture(harness.user.email);
    const uid = await append(fixture.source);
    const listed = await listing(uid);

    const contents: Uint8Array[] = [];
    for (const position of [3, 4]) {
      const part: RemoteAttachmentPart | null = pickAttachmentPart(
        listed.parts,
        reportMeta,
        position,
      );
      const sink = recordingSink();
      await read(uid, part?.section ?? '', 1_000_000, sink);
      contents.push(sink.content());
    }

    expect(contents).toEqual([...fixture.reports]);
  });

  it('stops at the byte limit', async () => {
    const uid = await append(partsFixture(harness.user.email).source);
    const sink = recordingSink();

    const result = await read(uid, '2', 100_000, sink);

    expect(result).toEqual({ kind: 'too_large' });
    expect(sink.received()).toBeLessThanOrEqual(100_001 + 65_536);
  });

  it('returns null for an expunged message', async () => {
    await append(partsFixture(harness.user.email).source);
    const uid = await append(partsFixture(harness.user.email).source);
    await admin.mailboxOpen('INBOX');
    await admin.messageDelete(String(uid), { uid: true });
    const sink = recordingSink();

    const listed = await harness.provider.fetchAttachmentParts('INBOX', uid, { uidValidity });
    const result = await read(uid, '2', 1_000_000, sink);

    expect(listed).toBeNull();
    expect(result).toBeNull();
    expect(sink.received()).toBe(0);
  });

  it('reads a quoted-printable part with the shortest lines at the limit', async () => {
    const bytes = 100_000;
    const uid = await singlePart('quoted-printable', '=41=\r\n'.repeat(bytes));
    const sink = recordingSink();

    const result = await read(uid, '2', bytes, sink);

    expect(result).toEqual({ kind: 'read', bytes });
    expect(Buffer.from(sink.content()).toString('latin1')).toBe('A'.repeat(bytes));
  });

  it('reads a base64 part wrapped at 4 characters at the limit', async () => {
    const content = randomContent(150_000);
    const uid = await singlePart('base64', base64Lines(content, 4));
    const sink = recordingSink();

    const result = await read(uid, '2', content.byteLength, sink);

    expect(result).toEqual({ kind: 'read', bytes: content.byteLength });
    expect(sink.content()).toEqual(content);
  });

  it('reads a base64 part wrapped at 16 characters at the limit', async () => {
    const content = randomContent(4_000_000);
    const uid = await singlePart('base64', base64Lines(content, 16));
    const sink = recordingSink();

    const result = await read(uid, '2', content.byteLength, sink);

    expect(result).toEqual({ kind: 'read', bytes: content.byteLength });
    expect(Buffer.compare(Buffer.from(sink.content()), Buffer.from(content))).toBe(0);
  }, 60_000);
});
