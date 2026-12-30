import assert from 'node:assert/strict';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { startAgentWorld } from '../agents/agent-world';
import { legacyApp } from '../app/app-generation';
import { continuedBooks } from '../capture/continued-books';
import { DISCORD_PAGE } from '../discord/discord-page';
import type { MailUser } from '../greenmail/mail-user';
import { guardLaunch } from '../guard/guard-launch';
import { legacyAppDir } from '../run/legacy-app';
import { reportScenario, withAppSession } from '../scenarios/app-session';
import { GuardedRun } from '../scenarios/guarded-run';
import { type MailProfile, withMailProfile } from '../scenarios/mail-profile';
import { onboardGreenMail } from '../scenarios/onboard';
import { startSlackWorld } from '../slack/slack-world';
import { OLD_PROFILES, type OldProfile, type OldWorld } from './old-profiles';
import { checkProfile } from './profile-checks';
import { DRAFT, fillProfile, type ProfileContent, readProfile } from './profile-content';

const NAME = 'profile-upgrade';
const THREADS = 12;
const STARTS = ['first start', 'second start'] as const;

interface Upgrade {
  readonly profile: OldProfile;
  readonly profileDir: string;
  readonly user: MailUser;
  readonly world: OldWorld;
  readonly openBook: ReturnType<typeof continuedBooks>;
}

const createOldProfile = async (
  { openBook, profile, profileDir, user, world }: Upgrade,
  launch: Awaited<ReturnType<typeof guardLaunch>>,
): Promise<ProfileContent> => {
  const options = { ...launch, profileDir, openBook, appDir: await legacyAppDir() };
  return withAppSession(`${NAME}/old`, options, async (session) => {
    const { page } = session;
    await onboardGreenMail({ ...session, user }, THREADS, legacyApp);
    await fillProfile(page, profile.features);
    await profile.connect(page, world);
    await session.screenshot(`${profile.name} old app`);
    const content = await readProfile(page, profile.sourceReads);
    const { features } = content.device as { readonly features: unknown };
    assert.deepEqual(features, profile.features, 'the old app stored its switches');
    return content;
  });
};

const upgradeProfile = async (upgrade: Upgrade): Promise<void> => {
  const { openBook, profile, profileDir, user, world } = upgrade;
  await mkdir(profileDir, { recursive: true });
  const launch = await guardLaunch(profileDir, {
    routes: [{ domain: 'slack.com', port: world.slack.port }],
    discordPage: DISCORD_PAGE,
  });
  const before = await createOldProfile(upgrade, launch);
  const run = new GuardedRun(NAME, { ...launch, profileDir, openBook });
  for (const start of STARTS) {
    await run.start((session) => checkProfile(session, profile, before, start));
  }
  await run.assertClean({
    secrets: [user.password, ...world.slack.secrets, ...world.agents.secrets],
    texts: [DRAFT.subject, DRAFT.body, ...world.slack.texts()],
  });
};

const problemOf = async (work: Promise<void>): Promise<readonly unknown[]> => {
  const [outcome] = await Promise.allSettled([work]);
  if (outcome.status === 'fulfilled') {
    return [];
  }
  const reason: unknown = outcome.reason;
  return [reason];
};

const upgradeAll = async ({ user, profileDir }: MailProfile): Promise<void> => {
  const openBook = continuedBooks(NAME);
  const problems: unknown[] = [];
  for (const profile of OLD_PROFILES) {
    const [slack, agents] = await Promise.all([startSlackWorld(), startAgentWorld()]);
    try {
      const upgrade = {
        profile,
        profileDir: join(profileDir, profile.name.replace(' ', '-')),
        user,
        world: { slack, agents },
        openBook,
      };
      problems.push(...(await problemOf(upgradeProfile(upgrade))));
    } finally {
      await Promise.all([slack.close(), agents.close()]);
    }
  }
  assert.deepEqual(problems, []);
};

export const runProfileUpgradeScenario = (): Promise<void> =>
  reportScenario(NAME, () => withMailProfile(NAME, upgradeAll));
