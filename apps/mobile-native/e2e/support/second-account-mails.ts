import { testInfra } from '@relay/config/test-infra';
import { createTransport } from 'nodemailer';
import type { GreenMailUser } from './greenmail-user.ts';

const { greenmail } = testInfra;

export const SECOND_ACCOUNT_SUBJECT = 'Pozdrav z druhého účtu';

export const deliverSecondAccountMail = async (second: GreenMailUser): Promise<void> => {
  const transport = createTransport({
    host: greenmail.host,
    port: greenmail.smtpPort,
    secure: false,
    auth: { user: second.email, pass: second.password },
  });
  try {
    await transport.sendMail({
      from: 'Druhý účet <druhy@relay.test>',
      to: second.email,
      subject: SECOND_ACCOUNT_SUBJECT,
      text: 'Ahoj, toto je mail v druhom účte.',
    });
  } finally {
    transport.close();
  }
};
