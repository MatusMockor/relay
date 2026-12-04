import { testInfra } from '@relay/config/test-infra';
import { createTransport } from 'nodemailer';
import type { GreenMailUser } from './greenmail-user.ts';

const { greenmail } = testInfra;

export const WELCOME_SUBJECT = 'Vitaj v Relay';
export const IDN_SENDER = 'info@bücher.example';
export const IDN_SENDER_ASCII = 'info@xn--bcher-kva.example';
export const DATED_HEADER = 'Tue, 10 Nov 2026 09:30:00 +0100';

const idnMailWithoutDateHeader = (to: string): string =>
  [
    `From: ${IDN_SENDER}`,
    `To: ${to}`,
    'Subject: =?UTF-8?Q?Objedn=C3=A1vka_kn=C3=ADh?=',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    'Tvoja objednávka je pripravená na vyzdvihnutie.',
    '',
  ].join('\r\n');

export const deliverSeedMails = async (user: GreenMailUser): Promise<void> => {
  const transport = createTransport({
    host: greenmail.host,
    port: greenmail.smtpPort,
    secure: false,
    auth: { user: user.email, pass: user.password },
  });
  await transport.sendMail({
    from: 'Tím Relay <tim@relay.test>',
    to: user.email,
    subject: WELCOME_SUBJECT,
    text: 'Ahoj, tvoja schránka je pripojená.',
  });
  await transport.sendMail({
    envelope: { from: IDN_SENDER_ASCII, to: user.email },
    raw: idnMailWithoutDateHeader(user.email),
  });
  await transport.sendMail({
    from: 'Účtáreň <uctaren@relay.test>',
    to: user.email,
    subject: 'Faktúra za október',
    text: 'Posielame ti faktúru za október.',
    date: DATED_HEADER,
  });
  transport.close();
};
