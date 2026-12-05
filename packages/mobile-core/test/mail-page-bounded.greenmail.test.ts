import { describe, expect, it, vi } from 'vitest';
import { MOBILE_REMOTE_BODY_MAX_BYTES } from '../src/core/mobile-core-input';
import {
  type IncomingMail,
  type MailPageFixture,
  pageRequest,
  readyPage,
} from './support/mail-page-fixture';
import { mailPageSuite } from './support/mail-page-suite';

const OLD_DATE = new Date('2024-01-15T10:00:00.000Z');

const receiveRemote = async (fixture: MailPageFixture, mail: IncomingMail) => {
  const message = await fixture.receive({ ...mail, date: OLD_DATE });
  fixture.harness.connection.postPower('suspend');
  await vi.waitFor(() => {
    expect(fixture.harness.logs.some((line) => line.includes('Pausing background work'))).toBe(
      true,
    );
  });
  await fixture.makeBodiesRemote();
  return message;
};

describe('mail.page bounded remote body against GreenMail', () => {
  const suite = mailPageSuite();

  it('opens a remote message with a 6 MB attachment without downloading it', async () => {
    const fixture = await suite.start();
    const message = await receiveRemote(fixture, {
      subject: 'Katalóg',
      text: 'Posielam katalóg.',
      html: '<p>Posielam náš nový katalóg</p>',
      attachments: [
        {
          filename: 'katalog.pdf',
          content: Buffer.alloc(6_000_000, 7),
          contentType: 'application/pdf',
        },
      ],
    });
    const before = fixture.harness.socketFactory.receivedBytes();

    const page = await fixture.page(pageRequest(message));
    const fetched = fixture.harness.socketFactory.receivedBytes() - before;

    expect(page).toMatchObject({
      ok: true,
      data: { status: 'ready', textBody: 'Posielam katalóg.' },
    });
    expect(readyPage(page)).toContain('Posielam náš nový katalóg');
    expect(fetched).toBeGreaterThan(0);
    expect(fetched).toBeLessThan(100_000);
  });

  it('returns too_large when the html alone exceeds the cap', async () => {
    const fixture = await suite.start();
    const message = await receiveRemote(fixture, {
      subject: 'Obrovský newsletter',
      text: 'Krátky text.',
      html: `<p>${'a'.repeat(MOBILE_REMOTE_BODY_MAX_BYTES)}</p>`,
    });
    const before = fixture.harness.socketFactory.receivedBytes();

    const page = await fixture.page(pageRequest(message));

    expect(page).toEqual({ ok: true, data: { status: 'too_large' } });
    expect(fixture.harness.socketFactory.receivedBytes() - before).toBeLessThan(100_000);
  });
});
