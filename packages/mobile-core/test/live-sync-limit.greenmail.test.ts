import { describe, expect, it } from 'vitest';
import { mailPageSuite } from './support/mail-page-suite';

const ATTACHMENT_BYTES = 3_000_000;

const inUidSet = (set: string, uid: number): boolean =>
  set.split(',').some((part) => {
    const [from, to = from] = part.split(':');
    const low = Number(from);
    const high = to === '*' ? Number.POSITIVE_INFINITY : Number(to);
    return uid >= Math.min(low, high) && uid <= Math.max(low, high);
  });

const sourceFetchesOf = (commands: string, uid: number): string[] =>
  commands
    .split('\r\n')
    .filter((line) => /UID FETCH /i.test(line) && /BODY\.PEEK\[\]/i.test(line))
    .filter((line) => inUidSet(/UID FETCH (\S+)/i.exec(line)?.[1] ?? '', uid));

describe('live sync source limit against GreenMail', () => {
  const suite = mailPageSuite();

  it('syncs a large mail from its summary and opens its body', async () => {
    const fixture = await suite.start();
    const { bridge } = fixture.harness.connection;

    const message = await fixture.receive({
      subject: 'Katalóg',
      text: 'Veľká príloha',
      attachments: [
        {
          filename: 'katalog.pdf',
          contentType: 'application/pdf',
          content: Buffer.alloc(ATTACHMENT_BYTES, 7),
        },
      ],
    });
    const commands = fixture.harness.socketFactory.postedText();
    const threads = await bridge.invoke('local.threads.list', { view: 'inbox' });
    const body = await bridge.invoke('local.messages.body', { messageId: message.id });

    expect(threads).toMatchObject({
      ok: true,
      data: { items: [expect.objectContaining({ subject: 'Katalóg', snippet: 'Veľká príloha' })] },
    });
    expect(message.attachments).toEqual([
      expect.objectContaining({ filename: 'katalog.pdf', contentType: 'application/pdf' }),
    ]);
    expect(message.attachments[0]?.size).toBeGreaterThan(ATTACHMENT_BYTES - 1);
    expect(commands).toMatch(/UID FETCH/);
    expect(sourceFetchesOf(commands, message.uid)).toEqual([]);
    expect(body).toMatchObject({ ok: true, data: { status: 'ok', textBody: 'Veľká príloha' } });
  });
});
