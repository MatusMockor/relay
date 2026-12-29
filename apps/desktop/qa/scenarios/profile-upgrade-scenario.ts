import assert from 'node:assert/strict';
import { watchConsole } from '../app/console-watch';
import { closeLayers } from '../app/layers';
import { continuedBooks } from '../capture/continued-books';
import type { MailUser } from '../greenmail/mail-user';
import { legacyAppDir } from '../run/legacy-app';
import { smallInbox } from '../seed/small-inbox';
import { appLogs, leaksIn } from '../sources/leak-checks';
import { type AppSession, reportScenario, scenarioLog, withAppSession } from './app-session';
import { type MailProfile, withMailProfile } from './mail-profile';
import { onboardGreenMail } from './onboard';
import { DRAFT, fillProfile, type ProfileContent, readProfile } from './profile-content';
import { checkProfile } from './profile-upgrade-checks';
import { stepRecorder } from './scenario-steps';

const NAME = 'profile-upgrade';
const THREADS = 12;
const RUNS = ['first start', 'second start'] as const;

const createOldProfile = async (session: AppSession, user: MailUser): Promise<ProfileContent> => {
  await onboardGreenMail({ ...session, user, seeded: smallInbox(user.email) }, THREADS);
  await fillProfile(session.page);
  return readProfile(session.page);
};

const checkRun = async (
  session: AppSession,
  before: ProfileContent,
  run: string,
): Promise<readonly string[]> => {
  const watch = watchConsole(session.page);
  const check = stepRecorder(session, () => closeLayers(session.page));
  await checkProfile(session, check, before, run);
  return [...check.failures, ...watch.problems];
};

const phases = async ({ user, profileDir }: MailProfile): Promise<void> => {
  const base = { profileDir, openBook: continuedBooks(NAME) };
  const appDir = await legacyAppDir();
  const before = await withAppSession(`${NAME}/old`, { ...base, appDir }, (session) =>
    createOldProfile(session, user),
  );
  const problems: string[] = [];
  for (const run of RUNS) {
    problems.push(
      ...(await withAppSession(`${NAME}/new`, base, (session) => checkRun(session, before, run))),
    );
  }
  const forbidden = { secrets: [user.password], texts: [DRAFT.subject, DRAFT.body] };
  problems.push(...leaksIn(await appLogs(profileDir), forbidden));
  scenarioLog(NAME)(`problems ${JSON.stringify(problems, null, 2)}`);
  assert.deepEqual(problems, []);
};

export const runProfileUpgradeScenario = (): Promise<void> =>
  reportScenario(NAME, () => withMailProfile(NAME, phases));
