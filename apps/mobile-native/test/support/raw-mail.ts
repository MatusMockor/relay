import type { GreenMailAccount } from '@relay/local-runtime/testing';
import { appendToFolder } from '../../e2e/support/imap-append';

const encodedWord = (text: string): string =>
  `=?UTF-8?B?${Buffer.from(text, 'utf8').toString('base64')}?=`;

export interface RawMail {
  readonly subject: string;
  readonly text: string;
  readonly date: Date;
}

const rawMail = (mailbox: GreenMailAccount, mail: RawMail): string =>
  [
    'From: Odosielateľ <odosielatel@relay.test>',
    `To: ${mailbox.email}`,
    `Subject: ${encodedWord(mail.subject)}`,
    `Date: ${mail.date.toUTCString()}`,
    `Message-ID: <${String(mail.date.getTime())}-${mailbox.email}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    mail.text,
    '',
  ].join('\r\n');

export const appendMail = (mailbox: GreenMailAccount, mail: RawMail): Promise<void> =>
  appendToFolder(mailbox, 'INBOX', rawMail(mailbox, mail), { internalDate: mail.date });
