import assert from 'node:assert/strict';
import { sendWritten, writeMail, writeReply } from '../app/compose';
import { waitForInbox } from '../app/inbox';
import type { QaApp } from '../app/qa-app';
import { invokeRelay } from '../app/relay-bridge';
import { continuedBooks } from '../capture/continued-books';
import { subjectsIn } from '../greenmail/mailbox-contents';
import type { MailUser } from '../greenmail/mail-user';
import { smallInbox, SMALL_INBOX_THREADS } from '../seed/small-inbox';
import { type AppSession, reportScenario, scenarioLog, withAppSession } from './app-session';
import { type MailProfile, withMailProfile } from './mail-profile';
import { onboardGreenMail } from './onboard';

const NAME = 'unsent-mail';
const REPLIED = 'Nová verzia cenníka';
const SETTLE_MS = 6_000;

type Close = (app: QaApp) => Promise<void>;

interface UnsentCase {
  readonly text: string;
  readonly close: Close;
  readonly leave: (session: AppSession, user: MailUser, text: string) => Promise<void>;
}

const quit: Close = (app) => app.close();

const closeWindow: Close = async (app) => {
  const closed = app.electron.waitForEvent('close');
  await app.electron.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().forEach((window) => {
      window.close();
    });
  });
  await closed;
};

const mailOf = (user: MailUser, text: string) => ({ to: user.email, subject: text, body: text });

const writing: UnsentCase['leave'] = ({ page }, user, text) => writeMail(page, mailOf(user, text));

const waiting: UnsentCase['leave'] = async (session, user, text) => {
  await writing(session, user, text);
  await sendWritten(session.page);
};

const replying: UnsentCase['leave'] = ({ page }, _user, text) => writeReply(page, REPLIED, text);

const replyWaiting: UnsentCase['leave'] = async (session, user, text) => {
  await replying(session, user, text);
  await sendWritten(session.page);
};

const CASES: readonly UnsentCase[] = [
  { text: 'Rozpísaný mail, koniec appky', close: quit, leave: writing },
  { text: 'Rozpísaný mail, zavreté okno', close: closeWindow, leave: writing },
  { text: 'Mail v odpočte, koniec appky', close: quit, leave: waiting },
  { text: 'Mail v odpočte, zavreté okno', close: closeWindow, leave: waiting },
  { text: 'Rozpísaná odpoveď, koniec appky', close: quit, leave: replying },
  { text: 'Odpoveď v odpočte, zavreté okno', close: closeWindow, leave: replyWaiting },
];

const draftBodies = async ({ page }: AppSession): Promise<string[]> =>
  ((await invokeRelay(page, 'local.drafts.list')) as { readonly body: string }[]).map(
    ({ body }) => body.split('\n')[0] ?? '',
  );

const phases = async ({ user, profileDir }: MailProfile): Promise<void> => {
  const step = scenarioLog(NAME);
  const options = { profileDir, openBook: continuedBooks(NAME) };
  const session = <Result>(run: (session: AppSession) => Promise<Result>) =>
    withAppSession(NAME, options, run);
  await session(async (first) => {
    await onboardGreenMail(
      { ...first, user, seeded: smallInbox(user.email) },
      SMALL_INBOX_THREADS.length,
    );
  });
  const before = (await subjectsIn(user, 'INBOX')).length;
  const lost: string[] = [];
  for (const { text, close, leave } of CASES) {
    await session(async (opened) => {
      await waitForInbox(opened.page, 1);
      await leave(opened, user, text);
      await opened.screenshot(text);
      await close(opened.app);
    });
    const kept = await session(async (reopened) => {
      await waitForInbox(reopened.page, 1);
      const bodies = await draftBodies(reopened);
      return bodies.filter((body) => body === text).length;
    });
    step(`${text}: ${String(kept)} draft`);
    lost.push(...(kept === 1 ? [] : [`${text}: ${String(kept)} drafts`]));
  }
  await session(async ({ page, screenshot }) => {
    await waitForInbox(page, 1);
    await page.waitForTimeout(SETTLE_MS);
    await page.keyboard.press('g');
    await page.keyboard.press('d');
    await screenshot('kept drafts');
  });
  assert.deepEqual(lost, []);
  assert.equal((await subjectsIn(user, 'INBOX')).length, before, 'nothing was sent by itself');
};

export const runUnsentMailScenario = (): Promise<void> =>
  reportScenario(NAME, () => withMailProfile(NAME, phases));
