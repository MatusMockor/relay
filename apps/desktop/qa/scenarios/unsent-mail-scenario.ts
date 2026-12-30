import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { sendWritten, writeMail, writeReply } from '../app/compose';
import { waitForInbox } from '../app/inbox';
import { openInbox } from '../app/places';
import {
  askReturned,
  confirmReturned,
  openReturned,
  returnedNotices,
} from '../app/returned-notice';
import type { QaApp } from '../app/qa-app';
import { recoveryCopies, leaveRecoveryCopy } from '../app/recovery-copy';
import { invokeRelay } from '../app/relay-bridge';
import { continuedBooks } from '../capture/continued-books';
import { takeThemed } from '../capture/themed-shots';
import { subjectsIn } from '../greenmail/mailbox-contents';
import type { MailUser } from '../greenmail/mail-user';
import { SMALL_INBOX_THREADS } from '../seed/small-inbox';
import { followSystemTheme } from '../app/system-theme';
import { type AppSession, reportScenario, scenarioLog, withAppSession } from './app-session';
import { type MailProfile, withMailProfile } from './mail-profile';
import { onboardGreenMail } from './onboard';

const NAME = 'unsent-mail';
const REPLIED = 'Nová verzia cenníka';
const SETTLE_MS = 6_000;
const LEFT_BEHIND = 'Text odložený v počítači';
const UNKNOWN_SEND = 'Mail s neistým odoslaním';
const SMALL_WINDOW = { width: 960, height: 600 };

type Close = (app: QaApp) => Promise<void>;

interface UnsentCase {
  readonly text: string;
  readonly close: Close;
  readonly leave: (session: AppSession, user: MailUser, text: string) => Promise<void>;
  readonly notice?: string;
}

const showInbox = async (page: Page): Promise<void> => {
  await openInbox(page);
  await waitForInbox(page);
};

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
  {
    text: 'Mail v odpočte, koniec appky',
    close: quit,
    leave: waiting,
    notice: 'Mail v odpočte, koniec appky',
  },
  {
    text: 'Mail v odpočte, zavreté okno',
    close: closeWindow,
    leave: waiting,
    notice: 'Mail v odpočte, zavreté okno',
  },
  { text: 'Rozpísaná odpoveď, koniec appky', close: quit, leave: replying },
  {
    text: 'Odpoveď v odpočte, zavreté okno',
    close: closeWindow,
    leave: replyWaiting,
    notice: `Re: ${REPLIED}`,
  },
];

const draftBodies = async ({ page }: AppSession): Promise<string[]> =>
  ((await invokeRelay(page, 'local.drafts.list')) as { readonly body: string }[]).map(
    ({ body }) => body.split('\n')[0] ?? '',
  );

const noticeProblems = async (
  session: AppSession,
  { text, notice }: UnsentCase,
): Promise<string[]> => {
  const expected = notice === undefined ? [] : [`Mail „${notice}“ sa neodoslal, je v Konceptoch.`];
  const shown = await returnedNotices(session.page, expected.length);
  if (shown.join() !== expected.join()) {
    return [`${text}: notices ${JSON.stringify(shown)}`];
  }
  if (notice === undefined) {
    return [];
  }
  await takeThemed(session, `notice ${text}`);
  const body = await openReturned(session.page);
  return body.startsWith(text) ? [] : [`${text}: the notice opened "${body}"`];
};

type RunSession = <Result>(run: (session: AppSession) => Promise<Result>) => Promise<Result>;

const recoveryCopyProblems = async (session: RunSession): Promise<string[]> => {
  await session(async ({ page }) => {
    await showInbox(page);
    await leaveRecoveryCopy(page, LEFT_BEHIND);
  });
  return session(async (reopened) => {
    const { page } = reopened;
    await showInbox(page);
    const shown = await returnedNotices(page, 1);
    await takeThemed(reopened, 'recovery copy');
    await page.setViewportSize(SMALL_WINDOW);
    await takeThemed(reopened, 'recovery copy 960x600');
    const body = await openReturned(page);
    const kept = (await draftBodies(reopened)).filter((text) => text === LEFT_BEHIND);
    const left = await recoveryCopies(page);
    return [
      ...(shown.length === 1 && shown[0]?.includes(LEFT_BEHIND) === true
        ? []
        : [`recovery copy: notices ${JSON.stringify(shown)}`]),
      ...(body === LEFT_BEHIND ? [] : [`recovery copy opened "${body}"`]),
      ...(kept.length === 1 ? [] : [`recovery copy: ${String(kept.length)} drafts`]),
      ...(left.length === 0 ? [] : ['the recovery copy stayed on the disk']),
    ];
  });
};

const unknownSendProblems = async (session: RunSession): Promise<string[]> => {
  await session(async ({ page }) => {
    await showInbox(page);
    await leaveRecoveryCopy(page, UNKNOWN_SEND, 'sending');
  });
  return session(async (reopened) => {
    const { page } = reopened;
    await showInbox(page);
    const [shown = ''] = await returnedNotices(page, 1);
    await askReturned(page);
    const early = (await draftBodies(reopened)).filter((text) => text === UNKNOWN_SEND);
    await takeThemed(reopened, 'unknown send');
    await page.setViewportSize(SMALL_WINDOW);
    await takeThemed(reopened, 'unknown send 960x600');
    const body = await confirmReturned(page);
    const left = await recoveryCopies(page);
    return [
      ...(shown.startsWith('Nie je isté') ? [] : [`unknown send: notice "${shown}"`]),
      ...(early.length === 0 ? [] : ['unknown send: a draft without the confirmation']),
      ...(body === UNKNOWN_SEND ? [] : [`unknown send opened "${body}"`]),
      ...(left.length === 0 ? [] : ['the copy of the unknown send stayed on the disk']),
    ];
  });
};

const phases = async ({ user, profileDir }: MailProfile): Promise<void> => {
  const step = scenarioLog(NAME);
  const options = { profileDir, openBook: continuedBooks(NAME) };
  const session: RunSession = (run) => withAppSession(NAME, options, run);
  await session(async (first) => {
    await onboardGreenMail({ ...first, user }, SMALL_INBOX_THREADS.length);
    await followSystemTheme(first);
  });
  const before = (await subjectsIn(user, 'INBOX')).length;
  const lost: string[] = [];
  for (const unsent of CASES) {
    const { text, close, leave } = unsent;
    await session(async (opened) => {
      await showInbox(opened.page);
      await leave(opened, user, text);
      await opened.screenshot(text);
      await close(opened.app);
    });
    const kept = await session(async (reopened) => {
      await showInbox(reopened.page);
      const bodies = await draftBodies(reopened);
      lost.push(...(await noticeProblems(reopened, unsent)));
      return bodies.filter((body) => body === text).length;
    });
    step(`${text}: ${String(kept)} draft`);
    lost.push(...(kept === 1 ? [] : [`${text}: ${String(kept)} drafts`]));
  }
  lost.push(...(await recoveryCopyProblems(session)));
  lost.push(...(await unknownSendProblems(session)));
  await session(async ({ page, screenshot }) => {
    await showInbox(page);
    await page.waitForTimeout(SETTLE_MS);
    lost.push(...(await returnedNotices(page, 0)).map((text) => `shown again: ${text}`));
    await page.keyboard.press('g');
    await page.keyboard.press('d');
    await screenshot('kept drafts');
  });
  assert.deepEqual(lost, []);
  assert.equal((await subjectsIn(user, 'INBOX')).length, before, 'nothing was sent by itself');
};

export const runUnsentMailScenario = (): Promise<void> =>
  reportScenario(NAME, () => withMailProfile(NAME, phases));
