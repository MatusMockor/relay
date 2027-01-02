import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { AGENT_ID } from '@relay/agent-overview/testing';
import type { Locator, Page } from 'playwright';
import { assertNoWrites } from '../agent-work/expect-writes';
import { main } from '../agent-work/work-view';
import { agentComment } from '../agents/paperclip/paperclip-issue';
import { SOURCES } from '../app/names';
import { takeInEverySize } from '../capture/small-window-shots';
import { eventually } from '../greenmail/eventually';
import { openRow, talkCalled, taskCalled } from './farm-acts';
import type { FarmContext } from './farm-context';
import { CONTENTS, ENDED, WAITING } from './farm-texts';
import { button, FARM } from './farm-view';
import { stockWaiting } from './farm-waiting';

const NEWEST = 'Na najnovšie';
const READ = 'Priebežná poznámka číslo 15.';
const ADDED = Array.from({ length: 6 }, (_, index) => `Doplnená správa ${String(index + 1)}.`);
const LAST_ADDED = ADDED.at(-1) ?? '';
const LINES = 30;
const SETTLE_MS = 1_500;
const MOST_MOVED = 12;

export const feed = (page: Page): Locator => main(page).getByRole('feed').locator('..');

const said = (page: Page, text: string): Locator =>
  main(page).getByRole('feed').getByText(text, { exact: true }).first();

const topOf = async (target: Locator): Promise<number> => {
  const box = await target.boundingBox();
  assert.ok(box !== null, 'the message is drawn');
  return box.y;
};

const isInView = async (page: Page, target: Locator): Promise<boolean> => {
  if ((await target.count()) === 0) {
    return false;
  }
  const [frame, box] = [await feed(page).boundingBox(), await target.boundingBox()];
  assert.ok(frame !== null);
  return box !== null && box.y >= frame.y && box.y + box.height <= frame.y + frame.height;
};

const waitInView = async (page: Page, target: Locator, message: string): Promise<void> => {
  const isSeen = await eventually(() => isInView(page, target), Boolean);
  assert.ok(isSeen, message);
};

const scrollBackTo = async (page: Page, target: Locator): Promise<void> => {
  await feed(page).hover();
  await eventually(async () => {
    await page.mouse.wheel(0, -250);
    await page.waitForTimeout(150);
    return isInView(page, target);
  }, Boolean);
  await page.waitForTimeout(SETTLE_MS);
  assert.ok(await isInView(page, target), 'the older message is read');
};

const keepPlace = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await openRow(page, SOURCES.paperclip, WAITING.prices);
  await waitInView(page, said(page, CONTENTS.lastWords), 'the task opens at its end');
  await scrollBackTo(page, said(page, READ));
  const before = await topOf(said(page, READ));
  await openRow(page, SOURCES.paperclip, WAITING.letter);
  const task = taskCalled(agents, WAITING.prices);
  const now = new Date().toISOString();
  task.comments.push(...ADDED.map((text) => agentComment(AGENT_ID, text, now)));
  task.updatedAt = now;
  await openRow(page, SOURCES.paperclip, WAITING.prices);
  await main(page).getByText(FARM.checking).first().waitFor({ state: 'detached' });
  await page.waitForTimeout(SETTLE_MS);
  const moved = Math.abs((await topOf(said(page, READ))) - before);
  assert.ok(moved <= MOST_MOVED, `the read message moved by ${String(moved)} px`);
  assert.equal(await isInView(page, said(page, LAST_ADDED)), false);
  await takeInEverySize(context, '7 back at the read place');
  await button(main(page), NEWEST).click();
  await waitInView(page, said(page, LAST_ADDED), 'the newest message is shown after a click');
  await button(main(page), NEWEST).waitFor({ state: 'detached' });
};

export const pixelsToEnd = (page: Page): Promise<number> =>
  feed(page).evaluate((node) => node.scrollHeight - node.scrollTop - node.clientHeight);

const followEnd = async ({ agents, page }: FarmContext): Promise<void> => {
  const talk = talkCalled(agents, ENDED.idle);
  const write = async (name: string): Promise<void> => {
    for (let line = 1; line <= LINES; line += 1) {
      talk.writes(`${name} ${String(line)}.\n\n`);
    }
    await waitInView(page, said(page, `${name} ${String(LINES)}.`), `${name} is followed`);
  };
  await openRow(page, SOURCES.hermes, ENDED.idle);
  talk.submit(randomUUID(), 'Opíš postup zálohovania.');
  await write('Prvý krok');
  await openRow(page, SOURCES.hermes, ENDED.hermesFailed);
  await openRow(page, SOURCES.hermes, ENDED.idle);
  await waitInView(page, said(page, 'Prvý krok 30.'), 'the run comes back at its end');
  await write('Druhý krok');
  await scrollBackTo(page, said(page, 'Druhý krok 5.'));
  const before = await topOf(said(page, 'Druhý krok 5.'));
  talk.writes('Kto číta vyššie, zostane tam.\n\n');
  await page.waitForTimeout(SETTLE_MS);
  const moved = Math.abs((await topOf(said(page, 'Druhý krok 5.'))) - before);
  assert.ok(moved <= MOST_MOVED, `the read line moved by ${String(moved)} px`);
  await button(main(page), NEWEST).click();
  await write('Tretí krok');
  talk.completes();
  talk.lastActiveAt = Date.now() / 1_000 - 85 * 60;
};

export const keepReadingPlaces = async (context: FarmContext): Promise<void> => {
  const { agents, check } = context;
  stockWaiting(agents);
  await check.attempt('7 a run with new messages comes back at the read place', () =>
    assertNoWrites(context, () => keepPlace(context)),
  );
  await check.attempt('7 the end of a live run is followed also after coming back', () =>
    assertNoWrites(context, () => followEnd(context)),
  );
  stockWaiting(agents);
};
