import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MailparserMessageParser } from '../../src';
import { FixedClock } from '../support/infrastructure';
import { type SectionHarness, startSectionHarness } from '../support/sections/section-harness';
import { attachment, message, multipart, part, text, utf8 } from '../support/sections/section-mime';

const parser = new MailparserMessageParser(new FixedClock(new Date('2026-11-15T10:00:00Z')));

const withPlain = (plain: ReturnType<typeof part>, extra: ReturnType<typeof part>[] = []) =>
  message(
    multipart('mixed', 'outer', [
      multipart('alternative', 'inner', [plain, text('text/html', '<p>Ahoj</p>')]),
      ...extra,
      attachment(20_000),
    ]),
  );

const HOSTILE = {
  'RFC 2231 charset': part(
    ["Content-Type: text/plain; charset*=utf-8''utf-8%0D%0AX-Evil%3A%201"],
    'Ahoj',
  ),
  'encoded word charset': part(
    ['Content-Type: text/plain; charset="=?utf-8?Q?utf-8=0D=0AX-Evil:_1?="'],
    'Ahoj',
  ),
  'charset whose latin1 byte is a line break': part(
    ["Content-Type: text/plain; charset*=utf-8''utf-8%C4%8D%C4%8AX-Evil%3A%201"],
    'Ahoj',
  ),
};

describe('ImapMailProvider.fetchBodyText synthetic header safety', () => {
  let harness: SectionHarness;

  beforeEach(async () => {
    harness = await startSectionHarness();
  });

  afterEach(async () => {
    await harness.close();
  });

  const read = (uid: number) =>
    harness.provider.fetchBodyText('INBOX', uid, { uidValidity: 7, maxBytes: 4_000 });

  it.each(Object.entries(HOSTILE))('refuses a CR LF in a %s', async (_name, plain) => {
    const uid = harness.stub.add(withPlain(plain));

    expect(await read(uid)).toMatchObject({ kind: 'incomplete' });
  });

  it('refuses a content type that is not an RFC 2045 token', async () => {
    const hostile = part(['Content-Type: text/pl"ain'], 'x');
    const uid = harness.stub.add(withPlain(text('text/plain', 'Ahoj'), [hostile]));

    expect(await read(uid)).toMatchObject({ kind: 'incomplete' });
  });

  it('uses random boundaries the parts cannot predict', async () => {
    const plain = text('text/plain', utf8('Ahoj, --relay-display-1 nie je hranica.'));
    const uid = harness.stub.add(withPlain(plain));

    const body = await read(uid);
    const synthetic = body?.kind === 'parts' ? Buffer.from(body.source).toString('latin1') : '';
    const parsed = await parser.parse(Buffer.from(synthetic, 'latin1'));

    expect(body).toMatchObject({ kind: 'parts', complete: true });
    expect(synthetic).toMatch(/boundary="relay-[0-9a-f]{24}"/);
    expect(parsed.textBody).toBe('Ahoj, --relay-display-1 nie je hranica.');
  });
});
