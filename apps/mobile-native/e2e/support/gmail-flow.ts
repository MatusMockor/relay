import { randomBytes } from 'node:crypto';
import { GOOGLE_TEST_CLIENT_ID, startGoogleSignInStub, testInfra } from '@relay/config/test-infra';
import { createTransport } from 'nodemailer';
import type { FlowFixtureStart } from './flow-fixture.ts';
import { createGreenMailUser, type GreenMailUser } from './greenmail-user.ts';

export const GOOGLE_STUB_PORT = 8096;
const ACCESS_TOKEN_SECONDS = 75;

const { greenmail } = testInfra;

const deliverGmailMail = async (user: GreenMailUser, subject: string): Promise<void> => {
  const transport = createTransport({
    host: greenmail.host,
    port: greenmail.smtpPort,
    secure: false,
    auth: { user: user.email, pass: user.password },
  });
  try {
    await transport.sendMail({
      from: 'Tím Gmailu <gmail-tim@relay.test>',
      to: user.email,
      subject,
      text: 'Ahoj, tvoj Gmail je pripojený cez Google.',
    });
  } finally {
    transport.close();
  }
};

const reasonOf = (failure: unknown): string =>
  failure instanceof Error ? failure.message : String(failure);

const startStub = (user: GreenMailUser, id: string, port: number) =>
  startGoogleSignInStub({
    email: user.email,
    subject: `google-e2e-${id}`,
    issueAccessToken: () => Promise.resolve(user.password),
    clientId: GOOGLE_TEST_CLIENT_ID,
    port,
    control: true,
    expiresInSeconds: ACCESS_TOKEN_SECONDS,
  });

export const startGmailFlow = async (
  port: number = GOOGLE_STUB_PORT,
): Promise<FlowFixtureStart> => {
  const id = randomBytes(6).toString('hex');
  const created = await createGreenMailUser(`gmail-e2e-${id}@gmail.com`);
  if (!created.ok) {
    return { ok: false, reason: created.reason };
  }
  const { user } = created;
  const subject = `Pozdrav z Gmailu ${id}`;
  try {
    await deliverGmailMail(user, subject);
    const stub = await startStub(user, id, port);
    return {
      ok: true,
      fixture: {
        env: { GMAIL_EMAIL: user.email, GMAIL_SUBJECT: subject, GOOGLE_STUB: stub.url },
        close: async () => {
          try {
            await stub.close();
          } finally {
            await user.remove();
          }
        },
      },
    };
  } catch (error) {
    await user.remove();
    return { ok: false, reason: `The Gmail fixture did not start: ${reasonOf(error)}` };
  }
};
