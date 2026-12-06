import { testInfra } from '@relay/config/test-infra';
import { createTransport, type Transporter } from 'nodemailer';
import { htmlChunks, MIN_CONTENT_BYTES, pdfChunks } from './large-content.ts';
import {
  type AttachmentSpec,
  type LargeMail,
  largeMailSource,
  type MailUser,
} from './large-mail-source.ts';

const { greenmail } = testInfra;

export const LARGE_ATTACHMENT_BYTES = 20_000_000;
export const LARGE_ATTACHMENT_SUBJECT = 'Veľká zmluva v prílohe';
export const LARGE_ATTACHMENT_NAME = 'velka-zmluva.pdf';
export const UNMATCHED_SUBJECT = 'Stránka bez zhody časti';
export const UNMATCHED_NAME = 'velka-stranka.html';
export const UNMATCHED_TYPE = 'text/x-amp-html';
export const PLAIN_SUBJECT_PREFIX = 'Bežná správa';

export { LARGE_ATTACHMENT_SENDER, type MailUser } from './large-mail-source.ts';

const transportFor = (user: MailUser): Transporter =>
  createTransport({
    host: greenmail.host,
    port: greenmail.smtpPort,
    secure: false,
    auth: { user: user.email, pass: user.password },
  });

const requireContentBytes = (bytes: number): void => {
  if (Number.isInteger(bytes) && bytes >= MIN_CONTENT_BYTES) {
    return;
  }
  throw new RangeError(`An attachment needs at least ${String(MIN_CONTENT_BYTES)} bytes`);
};

const send = async (transport: Transporter, user: MailUser, mail: LargeMail): Promise<void> => {
  await transport.sendMail({
    envelope: { from: 'archiv@relay.test', to: user.email },
    raw: largeMailSource(user, mail),
  });
};

const deliverAll = async (user: MailUser, mails: readonly LargeMail[]): Promise<void> => {
  const transport = transportFor(user);
  try {
    for (const mail of mails) {
      await send(transport, user, mail);
    }
  } finally {
    transport.close();
  }
};

const pdf = (name: string, bytes: number): AttachmentSpec => ({
  name,
  contentType: 'application/pdf',
  disposition: true,
  content: () => pdfChunks(bytes),
});

const numbered = (index: number): string => String(index).padStart(3, '0');

export const deliverLargeAttachmentMail = (user: MailUser, bytes: number): Promise<void> => {
  requireContentBytes(bytes);
  return deliverAll(user, [
    {
      subject: LARGE_ATTACHMENT_SUBJECT,
      text: 'Ahoj, v prílohe posielam veľkú zmluvu.',
      attachment: pdf(LARGE_ATTACHMENT_NAME, bytes),
    },
  ]);
};

export const deliverLargeMails = (user: MailUser, count: number, bytes: number): Promise<void> => {
  requireContentBytes(bytes);
  return deliverAll(
    user,
    Array.from({ length: count }, (_, offset) => ({
      subject: `Veľká správa ${numbered(offset + 1)}`,
      text: `Správa číslo ${String(offset + 1)} s veľkou prílohou.`,
      attachment: pdf(`priloha-${numbered(offset + 1)}.pdf`, bytes),
    })),
  );
};

export const deliverUnmatchedAttachmentMail = (user: MailUser, bytes: number): Promise<void> => {
  requireContentBytes(bytes);
  return deliverAll(user, [
    {
      subject: UNMATCHED_SUBJECT,
      text: 'Ahoj, v prílohe je stránka, ktorú treba čítať zo zdroja správy.',
      attachment: {
        name: UNMATCHED_NAME,
        contentType: UNMATCHED_TYPE,
        disposition: false,
        content: () => htmlChunks(bytes),
      },
    },
  ]);
};

export const deliverPlainMails = async (user: MailUser, count: number): Promise<void> => {
  const transport = transportFor(user);
  try {
    for (let index = 1; index <= count; index += 1) {
      await transport.sendMail({
        from: 'Bežná pošta <bezna@relay.test>',
        to: user.email,
        subject: `${PLAIN_SUBJECT_PREFIX} ${numbered(index)}`,
        text: `Bežná správa číslo ${String(index)} bez prílohy.`,
      });
    }
  } finally {
    transport.close();
  }
};
