import { randomBytes } from 'node:crypto';
import { testInfra } from '@relay/config/test-infra';
import type { GreenMailAccount } from '@relay/local-runtime/testing';
import { createDevRoutes, type DevRoutes } from '@relay/react-native-node/sockets';
import { callGreenMail } from './greenmail-api';

const { greenmail } = testInfra;

export interface GoogleMailbox {
  readonly email: string;
  readonly account: GreenMailAccount;
  issueAccessToken(): Promise<string>;
  remove(): Promise<void>;
}

const removeUser = async (email: string): Promise<void> => {
  await callGreenMail('DELETE', `/api/user/${encodeURIComponent(email)}`);
};

export const createGoogleMailbox = (): GoogleMailbox => {
  const email = `gmail-${randomBytes(6).toString('hex')}@relay.test`;
  let password = '';
  return {
    email,
    get account(): GreenMailAccount {
      return {
        email,
        password,
        host: greenmail.host,
        imapPort: greenmail.imapPort,
        smtpPort: greenmail.smtpPort,
        remove: () => removeUser(email),
      };
    },
    issueAccessToken: async () => {
      password = `ya29-${randomBytes(12).toString('hex')}`;
      await removeUser(email);
      const created = await callGreenMail(
        'POST',
        '/api/user',
        JSON.stringify({ email, login: email, password }),
      );
      expect(created.status).toBe(200);
      return password;
    },
    remove: () => removeUser(email),
  };
};

export const gmailRoutes = (): DevRoutes =>
  createDevRoutes([
    {
      from: { host: 'imap.gmail.com', port: 993 },
      to: { host: greenmail.host, port: greenmail.imapsPort },
    },
    {
      from: { host: 'smtp.gmail.com', port: 465 },
      to: { host: greenmail.host, port: greenmail.smtpsPort },
    },
  ]);
