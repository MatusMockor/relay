import { randomBytes } from 'node:crypto';
import { testInfra } from '@relay/config/test-infra';
import { startStartTlsServer } from '@relay/react-native-node/testing';
import { deliverAfterRotation } from './fix-password-mails.ts';
import { type GreenMailUser, rotateGreenMailUser } from './greenmail-user.ts';
import { type ControlAnswer, LOOPBACK_WEB_PORT, startLoopbackWeb } from './loopback-web.ts';
import { receivedMails } from './received-mails.ts';

const STARTTLS_SMTP_PORT = 3587;
const STARTTLS_IMAP_PORT = 3144;

export interface E2ePorts {
  readonly smtp: number;
  readonly imap: number;
  readonly web: number;
}

const E2E_PORTS: E2ePorts = {
  smtp: STARTTLS_SMTP_PORT,
  imap: STARTTLS_IMAP_PORT,
  web: LOOPBACK_WEB_PORT,
};

const { greenmail } = testInfra;

export interface E2eServerUsers {
  readonly fixPassword: GreenMailUser;
  readonly recipient: GreenMailUser;
}

export interface E2eServers {
  readonly webUrl: string;
  readonly newPassword: string;
  close(): Promise<void>;
}

type Close = () => Promise<void>;

const closeAll = async (closers: readonly Close[]): Promise<void> => {
  for (const close of [...closers].reverse()) {
    await close();
  }
};

const rotateAndDeliver = async (user: GreenMailUser, nextPassword: string): Promise<null> => {
  await deliverAfterRotation(await rotateGreenMailUser(user, nextPassword));
  return null;
};

const answerReceived = async (recipient: GreenMailUser): Promise<ControlAnswer> => ({
  json: await receivedMails(recipient.email),
});

const startAll = async (
  users: E2eServerUsers,
  ports: E2ePorts,
  closers: Close[],
): Promise<E2eServers> => {
  const smtp = await startStartTlsServer({
    protocol: 'smtp',
    port: ports.smtp,
    splitReplies: true,
  });
  closers.push(() => smtp.close());
  const imap = await startStartTlsServer({
    protocol: 'imap',
    port: ports.imap,
    splitReplies: true,
    forwardTo: { host: greenmail.host, port: greenmail.imapPort },
  });
  closers.push(() => imap.close());
  const newPassword = `pw-${randomBytes(6).toString('hex')}`;
  const web = await startLoopbackWeb(
    {
      'greenmail/rotate': () => rotateAndDeliver(users.fixPassword, newPassword),
      'greenmail/received': () => answerReceived(users.recipient),
    },
    ports.web,
  );
  closers.push(() => web.close());
  return { webUrl: web.url, newPassword, close: () => closeAll(closers) };
};

export const startE2eServers = async (
  users: E2eServerUsers,
  ports: E2ePorts = E2E_PORTS,
): Promise<E2eServers> => {
  const closers: Close[] = [];
  try {
    return await startAll(users, ports, closers);
  } catch (error) {
    await closeAll(closers);
    throw error;
  }
};
