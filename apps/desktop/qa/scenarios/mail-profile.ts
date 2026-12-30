import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readQaEnv } from '../config/qa-env';
import { createMailUser, deleteMailUser } from '../greenmail/greenmail-users';
import type { MailUser } from '../greenmail/mail-user';
import { seedMailbox } from '../seed/mail-seeder';
import { smallInbox } from '../seed/small-inbox';
import type { ScenarioName } from './registry';

export interface MailProfile {
  readonly user: MailUser;
  readonly profileDir: string;
}

export const withMailProfile = async (
  name: ScenarioName,
  run: (profile: MailProfile) => Promise<void>,
): Promise<void> => {
  const env = readQaEnv();
  const user = await createMailUser(name);
  const profileDir = await mkdtemp(join(tmpdir(), `relay-qa-${name}-`));
  try {
    await seedMailbox(user, smallInbox(user.email));
    await run({ user, profileDir });
  } finally {
    if (!env.QA_KEEP_USER) {
      await deleteMailUser(user.email);
    }
    if (!env.QA_KEEP_PROFILE) {
      await rm(profileDir, { recursive: true, force: true });
    }
  }
};
