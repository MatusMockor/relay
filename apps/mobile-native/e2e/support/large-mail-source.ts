import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { GreenMailUser } from './greenmail-user.ts';
import { base64Lines } from './large-content.ts';

const BOUNDARY = 'relay-large-mail';

export const LARGE_ATTACHMENT_SENDER = 'Archív dokumentov';

export type MailUser = Pick<GreenMailUser, 'email' | 'password'>;

export interface AttachmentSpec {
  readonly name: string;
  readonly contentType: string;
  readonly disposition: boolean;
  readonly content: () => Iterable<Buffer>;
}

export interface LargeMail {
  readonly subject: string;
  readonly text: string;
  readonly attachment: AttachmentSpec;
}

const encodedWord = (value: string): string =>
  `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;

const headerOf = (user: MailUser, mail: LargeMail): string =>
  [
    `From: ${encodedWord(LARGE_ATTACHMENT_SENDER)} <archiv@relay.test>`,
    `To: ${user.email}`,
    `Subject: ${encodedWord(mail.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <large-${randomUUID()}@fixtures.relay.test>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${BOUNDARY}"`,
    '',
    `--${BOUNDARY}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    mail.text,
    `--${BOUNDARY}`,
    '',
  ].join('\r\n');

const attachmentHeaderOf = ({ name, contentType, disposition }: AttachmentSpec): string =>
  [
    `Content-Type: ${contentType}; name="${name}"`,
    'Content-Transfer-Encoding: base64',
    ...(disposition ? [`Content-Disposition: attachment; filename="${name}"`] : []),
    '',
    '',
  ].join('\r\n');

function* chunksOf(user: MailUser, mail: LargeMail): Generator<Buffer> {
  yield Buffer.from(headerOf(user, mail) + attachmentHeaderOf(mail.attachment), 'utf8');
  yield* base64Lines(mail.attachment.content());
  yield Buffer.from(`--${BOUNDARY}--\r\n`, 'latin1');
}

export const largeMailSource = (user: MailUser, mail: LargeMail): Readable =>
  Readable.from(chunksOf(user, mail), { objectMode: false });
