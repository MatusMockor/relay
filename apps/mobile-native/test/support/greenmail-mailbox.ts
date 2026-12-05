import { randomBytes } from 'node:crypto';
import { request } from 'node:http';
import { testInfra } from '@relay/config/test-infra';
import type { GreenMailAccount } from '@relay/local-runtime/testing';

const { greenmail } = testInfra;
const NOT_FOUND = /not found/i;

interface GreenMailReply {
  readonly status: number;
  readonly body: string;
}

const callGreenMail = (method: string, path: string, body?: string): Promise<GreenMailReply> =>
  new Promise((resolve, reject) => {
    const call = request(
      new URL(path, greenmail.apiUrl),
      { method, agent: false, headers: { 'content-type': 'application/json' } },
      (response) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString() });
        });
      },
    );
    call.on('error', reject);
    call.end(body);
  });

const isGone = ({ status, body }: GreenMailReply): boolean =>
  status === 200 || status === 404 || (status === 400 && NOT_FOUND.test(body));

const randomEmail = (): string => `mobile-native-${randomBytes(6).toString('hex')}@relay.test`;

export const createGreenMailMailbox = async (
  email: string = randomEmail(),
): Promise<GreenMailAccount> => {
  const password = `pw-${randomBytes(6).toString('hex')}`;
  const created = await callGreenMail(
    'POST',
    '/api/user',
    JSON.stringify({ email, login: email, password }),
  );
  expect(created.status).toBe(200);
  return {
    email,
    password,
    host: greenmail.host,
    imapPort: greenmail.imapPort,
    smtpPort: greenmail.smtpPort,
    remove: async () => {
      const reply = await callGreenMail('DELETE', `/api/user/${encodeURIComponent(email)}`);
      expect({ ...reply, gone: isGone(reply) }).toMatchObject({ gone: true });
    },
  };
};
