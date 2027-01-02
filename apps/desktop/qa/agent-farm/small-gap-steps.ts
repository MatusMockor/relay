import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { AGENT_ID } from '@relay/agent-overview/testing';
import type { Page } from 'playwright';
import { assertNoWrites } from '../agent-work/expect-writes';
import { main } from '../agent-work/work-view';
import { agentComment, deskRun, finishRun } from '../agents/paperclip/paperclip-issue';
import { SOURCES } from '../app/names';
import { nextList } from '../app/places';
import { eventually } from '../greenmail/eventually';
import { openRow, talkCalled, taskCalled } from './farm-acts';
import type { FarmContext } from './farm-context';
import { ENDED } from './farm-texts';
import { reread, rowIn, showNext } from './farm-view';
import { feed, pixelsToEnd } from './reading-place-steps';

const LINES = 30;
const SETTLE_MS = 1_500;
const MOST_MISSING = 1;
const LEAVING_MS = 5_000;

const assertAtEnd = async (page: Page, when: string): Promise<void> => {
  await page.waitForTimeout(SETTLE_MS);
  const missing = await pixelsToEnd(page);
  assert.ok(missing <= MOST_MISSING, `${when}: ${String(missing)} px are missing to the end`);
};

const scrollToEnd = async (page: Page): Promise<void> => {
  await feed(page).hover();
  await page.mouse.wheel(0, 9_000);
  await assertAtEnd(page, 'before leaving');
};

const followAfterOneLine = async ({ agents, page }: FarmContext): Promise<void> => {
  const talk = talkCalled(agents, ENDED.idle);
  const write = (): void => {
    for (let line = 1; line <= LINES; line += 1) {
      talk.writes(`Riadok ${String(line)}.\n\n`);
    }
  };
  await openRow(page, SOURCES.hermes, ENDED.idle);
  talk.submit(randomUUID(), 'Opíš postup obnovy.');
  write();
  await main(page)
    .getByText(`Riadok ${String(LINES)}.`, { exact: true })
    .last()
    .waitFor();
  await scrollToEnd(page);
  await openRow(page, SOURCES.hermes, ENDED.hermesFailed);
  talk.writes('Jeden riadok navyše.\n\n');
  await openRow(page, SOURCES.hermes, ENDED.idle);
  try {
    await assertAtEnd(page, 'after coming back');
    write();
    await assertAtEnd(page, 'after more lines');
  } finally {
    talk.completes();
    talk.lastActiveAt = Date.now() / 1_000 - 85 * 60;
  }
};

const isInNext = async (page: Page, title: string): Promise<boolean> =>
  (await rowIn(nextList(page), title).count()) > 0;

const leaveNext = async ({ agents, page }: FarmContext): Promise<void> => {
  const task = taskCalled(agents, ENDED.finished);
  const run = deskRun(AGENT_ID, 'running', 2);
  const at = new Date().toISOString();
  task.runs.unshift(run);
  task.comments.push(
    ...Array.from({ length: LINES }, (_, index) =>
      agentComment(AGENT_ID, `Preložená strana ${String(index + 1)}.`, at),
    ),
  );
  Object.assign(task, { status: 'in_progress', updatedAt: at });
  await openRow(page, SOURCES.paperclip, ENDED.finished);
  await scrollToEnd(page);
  await openRow(page, SOURCES.hermes, ENDED.hermesFailed);
  finishRun(run, 'succeeded');
  Object.assign(task, { status: 'done', updatedAt: new Date().toISOString() });
  await reread(page);
  await showNext(page);
  await rowIn(nextList(page), ENDED.finished).waitFor();
  await openRow(page, SOURCES.paperclip, ENDED.finished);
  await page.waitForTimeout(SETTLE_MS);
  const missing = await pixelsToEnd(page);
  await showNext(page);
  const stays = await eventually(
    () => isInNext(page, ENDED.finished),
    (isListed) => !isListed,
    LEAVING_MS,
  );
  assert.ok(!stays, `the shown result stays in Na rade, ${String(missing)} px to the end`);
};

export const keepSmallGapsClosed = async (context: FarmContext): Promise<void> => {
  const { check } = context;
  await check.attempt('7 one line written meanwhile does not hide the end of a live run', () =>
    assertNoWrites(context, () => followAfterOneLine(context)),
  );
  await check.attempt('15 a result finished meanwhile leaves Na rade once it was shown', () =>
    assertNoWrites(context, () => leaveNext(context)),
  );
};
