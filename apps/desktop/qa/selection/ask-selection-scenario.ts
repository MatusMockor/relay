import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installStubAiCli, type StubAiCli } from '../ai/stub-ai-cli';
import { watchConsole } from '../app/console-watch';
import { closeLayers } from '../app/layers';
import { readQaEnv } from '../config/qa-env';
import { DISCORD_PAGE } from '../discord/discord-page';
import { createMailUser, deleteMailUser } from '../greenmail/greenmail-users';
import type { MailUser } from '../greenmail/mail-user';
import { GuardClient } from '../guard/guard-client';
import { guardLaunch } from '../guard/guard-launch';
import { type AppSession, withAppSession } from '../scenarios/app-session';
import { onboardGreenMail } from '../scenarios/onboard';
import { stepRecorder } from '../scenarios/scenario-steps';
import { seedMailbox } from '../seed/mail-seeder';
import { type SlackWorld, startSlackWorld } from '../slack/slack-world';
import { followSystemTheme } from '../sources/feature-steps';
import {
  askAboutHtmlMail,
  markHtmlMail,
  markInSmallWindow,
  markTextMail,
} from './mail-marking-steps';
import { MARKED_THREADS, markedMails } from './marked-mails';
import type { SelectionContext } from './selection-context';
import { askAboutSlack, connectSlack } from './slack-marking-steps';
import { fitTopBar } from './top-bar-steps';

const NAME = 'ask-selection';
const BLOCKED_MAIL_SCRIPT =
  /^error: (?:Executing inline event handler violates|Blocked script execution in 'about:srcdoc')/;
const STEP_TIMEOUT_MS = 10_000;
const PARTS = [
  markHtmlMail,
  askAboutHtmlMail,
  markInSmallWindow,
  markTextMail,
  connectSlack,
  askAboutSlack,
  fitTopBar,
] as const;

interface World {
  readonly user: MailUser;
  readonly slack: SlackWorld;
  readonly ai: StubAiCli;
  readonly profileDir: string;
}

const runParts = async (context: SelectionContext): Promise<void> => {
  const seeded = markedMails(context.user.email);
  await onboardGreenMail({ ...context, seeded }, MARKED_THREADS);
  await followSystemTheme(context);
  for (const part of PARTS) {
    await part(context);
  }
};

const runWorld = async ({ profileDir, ...world }: World): Promise<void> => {
  const { args, env } = await guardLaunch(profileDir, {
    routes: [{ domain: 'slack.com', port: world.slack.port }],
    discordPage: DISCORD_PAGE,
  });
  const options = { args, env: { ...env, PATH: world.ai.path }, profileDir };
  await withAppSession(NAME, options, async (session: AppSession) => {
    const { app, page, step } = session;
    const check = stepRecorder(session, () => closeLayers(page));
    const guard = new GuardClient(app.electron);
    const watch = watchConsole(page);
    page.setDefaultTimeout(STEP_TIMEOUT_MS);
    await runParts({ ...session, ...world, check });
    const report = {
      failures: check.failures,
      consoleProblems: watch.problems.filter((line) => !BLOCKED_MAIL_SCRIPT.test(line)),
      blockedHosts: [...new Set(await guard.blocked())],
    };
    step(`report ${JSON.stringify(report, null, 2)}`);
    assert.deepEqual([...report.failures, ...report.consoleProblems], []);
  });
};

export const runAskSelectionScenario = async (): Promise<void> => {
  const env = readQaEnv();
  const user = await createMailUser(NAME);
  const [slack, ai] = await Promise.all([startSlackWorld(), installStubAiCli()]);
  const profileDir = await mkdtemp(join(tmpdir(), `relay-qa-${NAME}-`));
  try {
    await seedMailbox(user, markedMails(user.email));
    await runWorld({ user, slack, ai, profileDir });
  } finally {
    await Promise.all([slack.close(), ai.dispose()]);
    if (!env.QA_KEEP_USER) {
      await deleteMailUser(user.email);
    }
    if (!env.QA_KEEP_PROFILE) {
      await rm(profileDir, { recursive: true, force: true });
    }
  }
};
