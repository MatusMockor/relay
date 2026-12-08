import { randomBytes } from 'node:crypto';
import { request } from 'node:http';
import type { GreenMailTestInfra } from './index';

export interface GoogleMailboxAccount {
  readonly email: string;
  readonly password: string;
  readonly host: string;
  readonly imapPort: number;
  readonly smtpPort: number;
  remove(): Promise<void>;
}

export interface GoogleMailbox {
  readonly email: string;
  readonly account: GoogleMailboxAccount;
  issueAccessToken(): Promise<string>;
  remove(): Promise<void>;
}

const callGreenMail = (
  greenmail: GreenMailTestInfra,
  method: string,
  path: string,
  body?: string,
): Promise<number> =>
  new Promise((resolve, reject) => {
    const call = request(
      new URL(path, greenmail.apiUrl),
      { method, agent: false, headers: { 'content-type': 'application/json' } },
      (response) => {
        response.resume();
        response.on('end', () => {
          resolve(response.statusCode ?? 0);
        });
      },
    );
    call.on('error', reject);
    call.end(body);
  });

const removeUser = async (greenmail: GreenMailTestInfra, email: string): Promise<void> => {
  await callGreenMail(greenmail, 'DELETE', `/api/user/${encodeURIComponent(email)}`);
};

const createUser = async (
  greenmail: GreenMailTestInfra,
  email: string,
  password: string,
): Promise<void> => {
  const body = JSON.stringify({ email, login: email, password });
  const status = await callGreenMail(greenmail, 'POST', '/api/user', body);
  if (status !== 200) {
    return Promise.reject(new Error(`GreenMail refused the user ${email}: ${String(status)}`));
  }
};

export const createGoogleMailbox = (greenmail: GreenMailTestInfra): GoogleMailbox => {
  const email = `gmail-${randomBytes(6).toString('hex')}@relay.test`;
  let password = '';
  return {
    email,
    get account(): GoogleMailboxAccount {
      return {
        email,
        password,
        host: greenmail.host,
        imapPort: greenmail.imapPort,
        smtpPort: greenmail.smtpPort,
        remove: () => removeUser(greenmail, email),
      };
    },
    issueAccessToken: async () => {
      password = `ya29-${randomBytes(12).toString('hex')}`;
      await removeUser(greenmail, email);
      await createUser(greenmail, email, password);
      return password;
    },
    remove: () => removeUser(greenmail, email),
  };
};
