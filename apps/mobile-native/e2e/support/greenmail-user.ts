import { randomBytes } from 'node:crypto';
import { testInfra } from '@relay/config/test-infra';

const { greenmail } = testInfra;

export interface GreenMailUser {
  readonly email: string;
  readonly password: string;
  remove(): Promise<void>;
}

const deleteUser = async (email: string): Promise<void> => {
  await fetch(`${greenmail.apiUrl}/api/user/${encodeURIComponent(email)}`, { method: 'DELETE' });
};

export const createGreenMailUser = async (): Promise<GreenMailUser> => {
  const email = `e2e-${randomBytes(6).toString('hex')}@relay.test`;
  const password = `pw-${randomBytes(6).toString('hex')}`;
  const response = await fetch(`${greenmail.apiUrl}/api/user`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, login: email, password }),
  });
  if (!response.ok) {
    throw new Error(`GreenMail refused the e2e user: HTTP ${String(response.status)}`);
  }
  return {
    email,
    password,
    remove: async () => {
      await deleteUser(email).catch(() => deleteUser(email));
    },
  };
};
