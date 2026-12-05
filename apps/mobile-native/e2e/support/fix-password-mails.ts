import { testInfra } from '@relay/config/test-infra';
import { createTransport } from 'nodemailer';
import type { GreenMailUser } from './greenmail-user.ts';

const { greenmail } = testInfra;

export const BEFORE_ROTATION_SUBJECT = 'Pred zmenou hesla';
export const AFTER_ROTATION_SUBJECT = 'Po zmene hesla';

const deliver = async (user: GreenMailUser, subject: string): Promise<void> => {
  const transport = createTransport({
    host: greenmail.host,
    port: greenmail.smtpPort,
    secure: false,
    auth: { user: user.email, pass: user.password },
  });
  try {
    await transport.sendMail({
      from: 'Správca pošty <spravca@relay.test>',
      to: user.email,
      subject,
      text: 'Ahoj, toto je správa pre opravu hesla.',
    });
  } finally {
    transport.close();
  }
};

export const deliverBeforeRotation = (user: GreenMailUser): Promise<void> =>
  deliver(user, BEFORE_ROTATION_SUBJECT);

export const deliverAfterRotation = (user: GreenMailUser): Promise<void> =>
  deliver(user, AFTER_ROTATION_SUBJECT);
