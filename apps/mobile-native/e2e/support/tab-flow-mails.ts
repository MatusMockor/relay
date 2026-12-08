import { testInfra } from '@relay/config/test-infra';
import { createTransport } from 'nodemailer';
import type { GreenMailUser } from './greenmail-user.ts';
import { appendToFolder } from './imap-append.ts';

const { greenmail } = testInfra;
const DAY_MS = 86_400_000;
const OLD_MAIL_AGE_DAYS = 400;

export const TASK_SUBJECT = 'Podpis zmluvy';
export const OLD_SEARCH_SUBJECT = 'Starý kalamár z povaly';
export const OLD_SEARCH_TEXT = 'Kalamár z povaly sme vyčistili, môžeš si ho vyzdvihnúť.';

const encodedHeader = (value: string): string =>
  `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;

const oldSearchMail = (user: GreenMailUser, date: Date): string =>
  [
    `From: ${encodedHeader('Starožitnosti')} <starozitnosti@relay.test>`,
    `To: ${user.email}`,
    `Subject: ${encodedHeader(OLD_SEARCH_SUBJECT)}`,
    `Date: ${date.toUTCString()}`,
    'Message-ID: <old-inkwell@fixtures.relay.test>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    OLD_SEARCH_TEXT,
    '',
  ].join('\r\n');

export const deliverTaskMail = async (shared: GreenMailUser): Promise<void> => {
  const transport = createTransport({
    host: greenmail.host,
    port: greenmail.smtpPort,
    secure: false,
    auth: { user: shared.email, pass: shared.password },
  });
  try {
    await transport.sendMail({
      from: 'Právne oddelenie <pravne@relay.test>',
      to: shared.email,
      subject: TASK_SUBJECT,
      text: 'Zmluvu treba podpísať do piatku.',
    });
  } finally {
    transport.close();
  }
};

export const appendOldSearchMail = async (shared: GreenMailUser): Promise<void> => {
  const date = new Date(Date.now() - OLD_MAIL_AGE_DAYS * DAY_MS);
  await appendToFolder(shared, 'INBOX', oldSearchMail(shared, date), { internalDate: date });
};
