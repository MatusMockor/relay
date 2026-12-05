import { randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { testInfra } from '@relay/config/test-infra';
import type { GreenMailAccount } from '@relay/local-runtime/testing';

const { greenmail } = testInfra;

const callGreenMail = (method: string, path: string, body?: string): Promise<number> =>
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

const randomEmail = (): string => `mobile-native-${randomBytes(6).toString('hex')}@relay.test`;

export const createGreenMailMailbox = async (
  email: string = randomEmail(),
): Promise<GreenMailAccount> => {
  const password = `pw-${randomBytes(6).toString('hex')}`;
  const status = await callGreenMail(
    'POST',
    '/api/user',
    JSON.stringify({ email, login: email, password }),
  );
  expect(status).toBe(200);
  return {
    email,
    password,
    host: greenmail.host,
    imapPort: greenmail.imapPort,
    smtpPort: greenmail.smtpPort,
    remove: async () => {
      await callGreenMail('DELETE', `/api/user/${encodeURIComponent(email)}`);
    },
  };
};
