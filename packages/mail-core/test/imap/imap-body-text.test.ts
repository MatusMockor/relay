import type { GreenMailUser } from '@relay/config/test-infra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { composeMime, ImapMailProvider, MailparserMessageParser } from '../../src';
import { createGreenMailUser, deleteGreenMailUser } from '../support/greenmail';
import { FixedClock } from '../support/infrastructure';
import { rawMail } from '../support/raw-mail';
import { RecordingClientFactory } from '../support/recording-client-factory';

const MAX_BYTES = 4_000_000;
const encoder = new TextEncoder();
const parser = new MailparserMessageParser(new FixedClock(new Date('2026-11-15T10:00:00.000Z')));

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

  it('reads the text and html parts like the parser, skipping a 6 MB attachment', async () => {
    const source = await newsletter(user.email, '<p>Novinky <b>tohto</b> týždňa</p>', 6_000_000);
    const { uid } = await provider.append('INBOX', source, {});
    const parsed = await parser.parse(source);

    const body = await provider.fetchBodyText('INBOX', uid ?? 0, { maxBytes: MAX_BYTES });

    expect(body).toEqual({
      kind: 'body',
      messageIdHeader: parsed.messageIdHeader,
      textBody: parsed.textBody,
      htmlBody: parsed.htmlBody,
    });
    expect(requested).not.toContain('source');
    expect(
      requested.map((part) => JSON.parse(part) as { key: string }).map(({ key }) => key),
    ).toEqual(['1.1', '1.2']);
  });

  it('reports too large without reading parts when the html alone exceeds the limit', async () => {
    const html = `<p>${'a'.repeat(MAX_BYTES)}</p>`;
    const { uid } = await provider.append('INBOX', await newsletter(user.email, html, 10), {});

    const body = await provider.fetchBodyText('INBOX', uid ?? 0, { maxBytes: MAX_BYTES });

    expect(body).toEqual({ kind: 'too_large' });
    expect(requested).toEqual([]);
  });

  it('decodes a quoted-printable latin2 single-part message', async () => {
    const source = latin2(user.email);
    const { uid } = await provider.append('INBOX', source, {});
    const parsed = await parser.parse(source);

    const body = await provider.fetchBodyText('INBOX', uid ?? 0, { maxBytes: MAX_BYTES });

    expect(parsed.textBody?.trimEnd()).toBe('Pekný deň, želám ti všetko dobré.');
    expect(body).toMatchObject({
      kind: 'body',
      messageIdHeader: '<latin2@partner.test>',
      htmlBody: null,
    });
    expect(body?.kind === 'body' ? body.textBody?.trimEnd() : null).toBe(
      'Pekný deň, želám ti všetko dobré.',
    );
  });

  it('returns null for a missing message', async () => {
    const { uid } = await provider.append('INBOX', rawMail({ to: user.email, subject: 'Iná' }), {});

    expect(
      await provider.fetchBodyText('INBOX', (uid ?? 0) + 50, { maxBytes: MAX_BYTES }),
    ).toBeNull();
  });
});
