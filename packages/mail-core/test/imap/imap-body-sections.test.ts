import { UidValidityChangedError, type RemoteBodyText } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MailparserMessageParser } from '../../src';
import { FixedClock } from '../support/infrastructure';
import { type SectionHarness, startSectionHarness } from '../support/sections/section-harness';
import { attachment, message, multipart, text, utf8 } from '../support/sections/section-mime';

const PLAIN = 'Ahoj, posielam katalóg.';
const HTML = '<p>Ahoj, posielam <b>katalóg</b>.</p>';
const PLAIN_BYTES = Buffer.byteLength(PLAIN);
const HTML_BYTES = Buffer.byteLength(HTML);
const BODY_BYTES = PLAIN_BYTES + HTML_BYTES;
const parser = new MailparserMessageParser(new FixedClock(new Date('2026-11-15T10:00:00Z')));

const newsletter = (extra: readonly ReturnType<typeof text>[] = []) =>
  message(
    multipart('mixed', 'outer', [
      multipart('alternative', 'inner', [
        text('text/plain', utf8(PLAIN)),
        text('text/html', utf8(HTML)),
      ]),
      ...extra,
      attachment(20_000),
    ]),
  );

const sourceOf = (read: RemoteBodyText | null): Uint8Array =>
  read !== null && (read.kind === 'parts' || read.kind === 'source')
    ? read.source
    : new Uint8Array();

describe('ImapMailProvider.fetchBodyText section reads', () => {
  let harness: SectionHarness;

  beforeEach(async () => {
    harness = await startSectionHarness();
  });

  afterEach(async () => {
    await harness.close();
  });

  const read = (uid: number, maxBytes: number) =>
    harness.provider.fetchBodyText('INBOX', uid, { uidValidity: 7, maxBytes });

  const fetchedSections = (): string[] =>
    harness.stub.commands
      .filter((command) => command.includes('BODY.PEEK['))
      .flatMap((command) =>
        [...command.matchAll(/BODY\.PEEK\[([^\]]*)\]/g)].map((m) => m[1] ?? ''),
      );

  it('reads only the header and text sections and parses like the whole message', async () => {
    const source = newsletter();
    const uid = harness.stub.add(source);

    const body = await read(uid, 4_000);
    const parsed = await parser.parse(sourceOf(body));
    const expected = await parser.parse(source);

    expect(body).toMatchObject({ kind: 'parts', complete: true });
    expect([parsed.textBody, parsed.htmlBody]).toEqual([expected.textBody, expected.htmlBody]);
    expect(parsed.messageIdHeader).toBe('<sections@partner.test>');
    expect(fetchedSections()).toEqual(['HEADER', '1.1', '1.2']);
  });

  it('accepts text sections that fill the budget exactly', async () => {
    const uid = harness.stub.add(newsletter());

    expect(await read(uid, BODY_BYTES)).toMatchObject({ kind: 'parts', complete: true });
  });

  it('refuses two sections that fit alone but not together, before reading them', async () => {
    const uid = harness.stub.add(newsletter());

    const body = await read(uid, BODY_BYTES - 1);

    expect(body).toEqual({
      kind: 'too_large',
      messageIdHeader: '<sections@partner.test>',
      bytes: 0,
    });
    expect(Math.max(PLAIN_BYTES, HTML_BYTES)).toBeLessThan(BODY_BYTES - 1);
    expect(fetchedSections()).toEqual([]);
  });

  it('treats a section one byte longer than its declared size as too large', async () => {
    const uid = harness.stub.add(newsletter());
    harness.stub.sizes = { '1.2': -1 };

    expect(await read(uid, 4_000)).toMatchObject({ kind: 'too_large' });
  });

  it('shows a section shorter than declared as an incomplete, non-cacheable body', async () => {
    const uid = harness.stub.add(newsletter());
    harness.stub.sections.set('1.2', 'short');

    expect(await read(uid, 4_000)).toMatchObject({ kind: 'parts', complete: false });
  });

  it.each(['omit', 'nil'] as const)('refuses a %s text section as incomplete', async (fault) => {
    const uid = harness.stub.add(newsletter());
    harness.stub.sections.set('1.1', fault);

    expect(await read(uid, 4_000)).toMatchObject({ kind: 'incomplete' });
  });

  it('reads a message whole within an exact budget and its body alone just above it', async () => {
    const source = message(text('text/plain', utf8(PLAIN)));
    const uid = harness.stub.add(source);

    const body = await read(uid, source.length);

    expect(body).toEqual({ kind: 'source', source: new Uint8Array(source), bytes: source.length });
    expect(await read(uid, source.length - 1)).toMatchObject({ kind: 'parts', complete: true });
    expect(await read(uid, PLAIN_BYTES - 1)).toMatchObject({ kind: 'too_large' });
  });

  it('checks the expected UIDVALIDITY before reading', async () => {
    const uid = harness.stub.add(newsletter());
    harness.stub.uidValidity = 8;

    await expect(read(uid, 4_000)).rejects.toBeInstanceOf(UidValidityChangedError);
    expect(fetchedSections()).toEqual([]);
  });

  it('leaves out an inline text file and keeps delivery status that fits', async () => {
    const named = text('text/plain', 'x'.repeat(10_000), [
      'Content-Disposition: inline; filename="log.txt"',
    ]);
    const status = text('message/delivery-status', 'Reporting-MTA: dns; mx.partner.test');
    const source = newsletter([named, status]);
    const uid = harness.stub.add(source);

    const body = await read(uid, 4_000);
    const parsed = await parser.parse(sourceOf(body));

    expect(body).toMatchObject({ kind: 'parts', complete: true });
    expect(parsed.textBody).toContain('Reporting-MTA: dns; mx.partner.test');
    expect(parsed.textBody).not.toContain('xxxx');
    expect(fetchedSections()).toEqual(['HEADER', '1.1', '1.2', '3']);
  });
});
