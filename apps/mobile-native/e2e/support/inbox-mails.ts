import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { testInfra } from '@relay/config/test-infra';
import { createTransport, type Transporter } from 'nodemailer';
import type { GreenMailUser } from './greenmail-user.ts';
import { appendToFolder } from './imap-append.ts';

const { greenmail } = testInfra;
const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');
const FIXTURES = ['attachment', 'cid-images', 'newsletter', 'hostile'] as const;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

export const BULK_MAIL_COUNT = 205;
export const SENT_SUBJECT = 'Odoslaná ponuka';

const bulkSubject = (index: number): string => `Hromadná správa ${String(index).padStart(3, '0')}`;

const transportFor = (user: GreenMailUser): Transporter =>
  createTransport({
    host: greenmail.host,
    port: greenmail.smtpPort,
    secure: false,
    pool: true,
    maxConnections: 4,
    auth: { user: user.email, pass: user.password },
  });

const deliverBulkMails = async (transport: Transporter, user: GreenMailUser): Promise<void> => {
  const oldest = Date.now() - 2 * DAY_MS - BULK_MAIL_COUNT * MINUTE_MS;
  await Promise.all(
    Array.from({ length: BULK_MAIL_COUNT }, (_, offset) =>
      transport.sendMail({
        from: 'Hromadná pošta <hromadna@relay.test>',
        to: user.email,
        subject: bulkSubject(offset + 1),
        text: `Správa číslo ${String(offset + 1)} na otestovanie stránkovania.`,
        date: new Date(oldest + offset * MINUTE_MS),
      }),
    ),
  );
};

const deliverFixtures = async (transport: Transporter, user: GreenMailUser): Promise<void> => {
  for (const name of FIXTURES) {
    await transport.sendMail({
      envelope: { from: 'fixtures@relay.test', to: user.email },
      raw: readFileSync(join(FIXTURES_DIR, `${name}.eml`), 'utf8').replace(/\r?\n/g, '\r\n'),
    });
  }
};

const sentMail = (user: GreenMailUser): string =>
  [
    `From: ${user.email}`,
    'To: Klient <klient@relay.test>',
    `Subject: =?UTF-8?B?${Buffer.from(SENT_SUBJECT, 'utf8').toString('base64')}?=`,
    `Date: ${new Date(Date.now() - DAY_MS).toUTCString()}`,
    'Message-ID: <sent-offer@fixtures.relay.test>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    'Posielam ponuku, ktorú sme spolu prebrali.',
    '',
  ].join('\r\n');

export const deliverInboxMails = async (user: GreenMailUser): Promise<void> => {
  const transport = transportFor(user);
  try {
    await deliverBulkMails(transport, user);
    await appendToFolder(user, 'Sent', sentMail(user));
    await deliverFixtures(transport, user);
  } finally {
    transport.close();
  }
};
