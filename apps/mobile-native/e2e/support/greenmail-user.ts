import { randomBytes } from 'node:crypto';
import { testInfra } from '@relay/config/test-infra';
import { callGreenMail } from '../../test/support/greenmail-api.ts';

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

const isOk = (status: number): boolean => status >= 200 && status < 300;

const deleteUser = async (email: string): Promise<boolean> => {
  const reply = await callGreenMail('DELETE', `/api/user/${encodeURIComponent(email)}`).catch(
    () => undefined,
  );
  return reply !== undefined && isOk(reply.status);
};

const removeUser = async (email: string): Promise<void> => {
  if ((await deleteUser(email)) || (await deleteUser(email))) {
    return;
  }
  console.warn(`[e2e] Could not delete the GreenMail user ${email}.`);
};

const postUser = async (email: string, password: string): Promise<string | null> => {
  try {
    const reply = await callGreenMail(
      'POST',
      '/api/user',
      JSON.stringify({ email, login: email, password }),
    );
    return isOk(reply.status)
      ? null
      : `GreenMail refused the e2e user: HTTP ${String(reply.status)}`;
  } catch (failure) {
    return `GreenMail is not reachable at ${greenmail.apiUrl}: ${reasonOf(failure)}`;
  }
};

const randomE2eEmail = (): string => `e2e-${randomBytes(6).toString('hex')}@relay.test`;

export const createGreenMailUser = async (
  email: string = randomE2eEmail(),
): Promise<GreenMailUserResult> => {
  const password = `pw-${randomBytes(6).toString('hex')}`;
  const failure = await postUser(email, password);
  if (failure !== null) {
    return { ok: false, reason: failure };
  }
  return { ok: true, user: { email, password, remove: () => removeUser(email) } };
};

export const rotateGreenMailUser = async (
  user: GreenMailUser,
  nextPassword: string,
): Promise<GreenMailUser> => {
  if (!(await deleteUser(user.email))) {
    throw new Error(`GreenMail did not delete the e2e user ${user.email}`);
  }
  const failure = await postUser(user.email, nextPassword);
  if (failure !== null) {
    throw new Error(failure);
  }
  return { ...user, password: nextPassword };
};
