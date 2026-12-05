import type { GreenMailUser } from '@relay/config/test-infra';
import { type RemoteBodyText, UidValidityChangedError } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { composeMime, ImapMailProvider, MailparserMessageParser } from '../../src';
import { createGreenMailUser, deleteGreenMailUser } from '../support/greenmail';
import { FixedClock } from '../support/infrastructure';
import { rawMail } from '../support/raw-mail';
import { RecordingClientFactory } from '../support/recording-client-factory';

const MAX_BYTES = 4_000_000;
const encoder = new TextEncoder();
const parser = new MailparserMessageParser(new FixedClock(new Date('2026-11-15T10:00:00.000Z')));

const sourceOf = (read: RemoteBodyText | null): Uint8Array =>
  read !== null && (read.kind === 'parts' || read.kind === 'source')
    ? read.source
    : new Uint8Array();

const newsletter = async (to: string, html: string, attachmentBytes: number) => {
  const { raw } = await composeMime({
    from: { name: 'Peter', email: 'peter@partner.test' },
    to: [{ name: null, email: to }],
    cc: [],
    bcc: [],
    subject: 'Novinky',
    text: 'Novinky tohto týždňa.',
    html,
    inReplyTo: null,
    references: [],
    attachments: [
      {
        filename: 'katalog.pdf',
        contentType: 'application/pdf',
        content: new Uint8Array(attachmentBytes).fill(65),
      },
    ],
  });
  return new Uint8Array(raw);
};

const latin2 = (to: string): Uint8Array =>
  encoder.encode(
    [
      'From: Peter <peter@partner.test>',
      `To: ${to}`,
      'Subject: Pozdrav',
      'Date: Sun, 15 Nov 2026 10:00:00 +0100',
      'Message-ID: <latin2@partner.test>',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=iso-8859-2',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'Pekn=FD de=F2, =BEel=E1m ti v=B9etko dobr=E9.',
      '',
    ].join('\r\n'),
  );

describe('ImapMailProvider.fetchBodyText against GreenMail', () => {
  let user: GreenMailUser;
  let provider: ImapMailProvider;
  let requested: string[];

  beforeEach(async () => {
    user = await createGreenMailUser();
    requested = [];
    const factory = new RecordingClientFactory(user, [], (client) => {
      const fetchOne = client.fetchOne.bind(client);
      client.fetchOne = (range, query, options) => {
        requested.push(...(query.source === undefined ? [] : ['source']));
        requested.push(...(query.bodyParts ?? []).map((part) => JSON.stringify(part)));
        return fetchOne(range, query, options);
      };
    });
    provider = new ImapMailProvider(factory);
  });

  afterEach(async () => {
    await provider.close();
    await deleteGreenMailUser(user);
  });

  const append = async (source: Uint8Array) => {
    const appended = await provider.append('INBOX', source, {});
    return { uid: appended.uid ?? 0, uidValidity: appended.uidValidity ?? 0 };
  };

  const requestedKeys = (): string[] =>
    requested
      .filter((entry) => entry !== 'source')
      .map((entry) => (JSON.parse(entry) as { key: string }).key);

  it('reads the header and text parts of a message with a 6 MB attachment', async () => {
    const source = await newsletter(user.email, '<p>Novinky <b>tohto</b> týždňa</p>', 6_000_000);
    const { uid, uidValidity } = await append(source);
    const expected = await parser.parse(source);

    const body = await provider.fetchBodyText('INBOX', uid, { uidValidity, maxBytes: MAX_BYTES });
    const parsed = await parser.parse(sourceOf(body));

    expect(body?.kind).toBe('parts');
    expect(body?.bytes).toBeLessThan(10_000);
    expect(parsed.messageIdHeader).toBe(expected.messageIdHeader);
    expect([parsed.textBody?.trim(), parsed.htmlBody?.trim()]).toEqual([
      expected.textBody?.trim(),
      expected.htmlBody?.trim(),
    ]);
    expect(requested).not.toContain('source');
    expect(requestedKeys()).toEqual(['HEADER', '1.1', '1.2']);
  });

  it('reports too large without reading parts when the html alone exceeds the limit', async () => {
    const html = `<p>${'a'.repeat(MAX_BYTES)}</p>`;
    const source = await newsletter(user.email, html, 10);
    const { uid, uidValidity } = await append(source);
    const expected = await parser.parse(source);

    const body = await provider.fetchBodyText('INBOX', uid, { uidValidity, maxBytes: MAX_BYTES });

    expect(body).toEqual({
      kind: 'too_large',
      messageIdHeader: expected.messageIdHeader,
      bytes: 0,
    });
    expect(requested).toEqual([]);
  });

  it('reads a small quoted-printable latin2 message whole', async () => {
    const source = latin2(user.email);
    const { uid, uidValidity } = await append(source);

    const body = await provider.fetchBodyText('INBOX', uid, { uidValidity, maxBytes: MAX_BYTES });
    const parsed = await parser.parse(sourceOf(body));

    expect(body?.kind).toBe('source');
    expect(parsed.messageIdHeader).toBe('<latin2@partner.test>');
    expect(parsed.textBody?.trimEnd()).toBe('Pekný deň, želám ti všetko dobré.');
    expect(requested).toEqual(['source']);
  });

  it('refuses to read under a different UIDVALIDITY', async () => {
    const { uid, uidValidity } = await append(latin2(user.email));

    await expect(
      provider.fetchBodyText('INBOX', uid, { uidValidity: uidValidity + 1, maxBytes: MAX_BYTES }),
    ).rejects.toBeInstanceOf(UidValidityChangedError);
    expect(requested).toEqual([]);
  });

  it('returns null for a missing message', async () => {
    const { uid, uidValidity } = await append(rawMail({ to: user.email, subject: 'Iná' }));

    expect(
      await provider.fetchBodyText('INBOX', uid + 50, { uidValidity, maxBytes: MAX_BYTES }),
    ).toBeNull();
  });
});
