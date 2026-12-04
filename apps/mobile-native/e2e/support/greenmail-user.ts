import { randomBytes } from 'node:crypto';
import { testInfra } from '@relay/config/test-infra';

const { greenmail } = testInfra;

export interface GreenMailUser {
  readonly email: string;
  readonly password: string;
  remove(): Promise<void>;
}

export type GreenMailUserResult =
  | { readonly ok: true; readonly user: GreenMailUser }
  | { readonly ok: false; readonly reason: string };

const reasonOf = (failure: unknown): string =>
  failure instanceof Error ? failure.message : String(failure);

const deleteUser = async (email: string): Promise<boolean> => {
  const response = await fetch(`${greenmail.apiUrl}/api/user/${encodeURIComponent(email)}`, {
    method: 'DELETE',
  }).catch(() => undefined);
  return response?.ok ?? false;
};

const removeUser = async (email: string): Promise<void> => {
  if ((await deleteUser(email)) || (await deleteUser(email))) {
    return;
  }
  console.warn(`[e2e] Could not delete the GreenMail user ${email}.`);
};

const postUser = async (email: string, password: string): Promise<string | null> => {
  try {
    const response = await fetch(`${greenmail.apiUrl}/api/user`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, login: email, password }),
    });
    return response.ok ? null : `GreenMail refused the e2e user: HTTP ${String(response.status)}`;
  } catch (failure) {
    return `GreenMail is not reachable at ${greenmail.apiUrl}: ${reasonOf(failure)}`;
  }
};

export const createGreenMailUser = async (): Promise<GreenMailUserResult> => {
  const email = `e2e-${randomBytes(6).toString('hex')}@relay.test`;
  const password = `pw-${randomBytes(6).toString('hex')}`;
  const failure = await postUser(email, password);
  if (failure !== null) {
    return { ok: false, reason: failure };
  }
  return { ok: true, user: { email, password, remove: () => removeUser(email) } };
};
