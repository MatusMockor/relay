import { testInfra } from '@relay/config/test-infra';
import { createTransport } from 'nodemailer';
import { type GreenMailUser, rotateGreenMailUser } from './greenmail-user.ts';

const { greenmail } = testInfra;

export const SWIPE_SUBJECT = 'Porada o rozpočte';
export const QUESTION_SUBJECT = 'Otázka k ponuke';

const deliver = async (
  user: GreenMailUser,
  mail: { readonly from: string; readonly subject: string; readonly text: string },
): Promise<void> => {
  const transport = createTransport({
    host: greenmail.host,
    port: greenmail.smtpPort,
    secure: false,
    auth: { user: user.email, pass: user.password },
  });
  try {
    await transport.sendMail({ ...mail, to: user.email });
  } finally {
    transport.close();
  }
};

export const emptyRecipientMailbox = async (recipient: GreenMailUser): Promise<void> => {
  await rotateGreenMailUser(recipient, recipient.password);
};

export const deliverSwipeMail = (shared: GreenMailUser): Promise<void> =>
  deliver(shared, {
    from: 'Plánovanie <planovanie@relay.test>',
    subject: SWIPE_SUBJECT,
    text: 'Poradu o rozpočte presúvame na štvrtok.',
  });

export const deliverQuestionMail = (
  shared: GreenMailUser,
  recipient: GreenMailUser,
): Promise<void> =>
  deliver(shared, {
    from: `Klientka <${recipient.email}>`,
    subject: QUESTION_SUBJECT,
    text: 'Dobrý deň, platí ešte ponuka z minulého týždňa?',
  });
