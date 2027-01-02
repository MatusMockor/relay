import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Page } from 'playwright';
import { assertNoWrites } from '../agent-work/expect-writes';
import { composer, main, WORK } from '../agent-work/work-view';
import type { HermesConversation } from '../agents/hermes/hermes-conversation';
import { SOURCES } from '../app/names';
import { resizeWindow, SMALLEST } from '../app/window-size';
import { readQaEnv } from '../config/qa-env';
import { openRow, talkCalled } from './farm-acts';
import type { FarmContext } from './farm-context';
import { ENDED } from './farm-texts';
import { button } from './farm-view';
import { feed, pixelsToEnd } from './reading-place-steps';

const NEWEST = 'Na najnovšie';
const LINES = 30;
const SETTLE_MS = 1_000;
const MOST_MISSING = 1;
const MOST_UNSEEN = 14;
const DRAFT = Array.from({ length: 6 }, (_, index) => `Poznámka ${String(index + 1)}`).join('\n');
const WHEEL_STEPS = [-10, -10, -20, -20, -20];

interface Shown {
  readonly missing: number;
  readonly isOffered: boolean;
  readonly height: number;
}

const shown = async (page: Page): Promise<Shown> => {
  await page.waitForTimeout(SETTLE_MS);
  return {
    missing: Math.round(await pixelsToEnd(page)),
    isOffered: (await button(main(page), NEWEST).count()) > 0,
    height: await feed(page).evaluate(({ clientHeight }) => clientHeight),
  };
};

const expectEnd = async ({ page, step }: FarmContext, when: string): Promise<void> => {
  const { missing, isOffered, height } = await shown(page);
  step(`end of the feed, ${when}: ${String(missing)} px missing, feed ${String(height)} px high`);
  assert.ok(missing <= MOST_MISSING, `${when}: ${String(missing)} px are missing to the end`);
  assert.equal(isOffered, false, `${when}: the newest message is offered at the end`);
};

const write = (talk: HermesConversation, count: number): void => {
  for (let line = 1; line <= count; line += 1) {
    talk.writes(`Krok ${String(line)}.\n\n`);
  }
};

const writeShown = async (page: Page, talk: HermesConversation, count: number): Promise<void> => {
  const last = `Posledný krok ${randomUUID().slice(0, 8)}.`;
  write(talk, count - 1);
  talk.writes(`${last}\n\n`);
  await main(page).getByText(last, { exact: true }).waitFor();
};

const withLiveTalk = async (
  context: FarmContext,
  check: (talk: HermesConversation) => Promise<void>,
): Promise<void> => {
  const { agents, page } = context;
  const talk = talkCalled(agents, ENDED.idle);
  await openRow(page, SOURCES.hermes, ENDED.idle);
  talk.submit(randomUUID(), 'Opíš postup kontroly.');
  await writeShown(page, talk, LINES);
  await feed(page).hover();
  await page.mouse.wheel(0, 9_000);
  try {
    await expectEnd(context, 'before the check');
    await check(talk);
  } finally {
    talk.completes();
    talk.lastActiveAt = Date.now() / 1_000 - 85 * 60;
  }
};

const returnWith = async (context: FarmContext, talk: HermesConversation, count: number) => {
  const { page } = context;
  await openRow(page, SOURCES.hermes, ENDED.hermesFailed);
  write(talk, count);
  await openRow(page, SOURCES.hermes, ENDED.idle);
};

const returnToEnd = (context: FarmContext): Promise<void> =>
  withLiveTalk(context, async (talk) => {
    for (const count of [0, 1, 2]) {
      await returnWith(context, talk, count);
      await expectEnd(context, `back with ${String(count)} new lines`);
      await writeShown(context.page, talk, 3);
      await expectEnd(context, `3 more lines after ${String(count)}`);
    }
    await returnWith(context, talk, 12);
    const { missing, isOffered } = await shown(context.page);
    context.step(`back with 12 new lines: ${String(missing)} px missing, offered`);
    assert.ok(missing > MOST_UNSEEN, 'the reading stays where it ended');
    assert.ok(isOffered, 'the newest message is offered');
  });

const keepEndInEverySize = (context: FarmContext): Promise<void> =>
  withLiveTalk(context, async (talk) => {
    const { app, page } = context;
    const { QA_WINDOW_WIDTH: width, QA_WINDOW_HEIGHT: height } = readQaEnv();
    const field = composer(page, WORK.hermesField);
    await field.fill(DRAFT);
    await expectEnd(context, 'with a taller field');
    await writeShown(page, talk, 1);
    await expectEnd(context, 'a line under a taller field');
    await field.fill('');
    await expectEnd(context, 'with a lower field');
    await resizeWindow(app.electron, page, SMALLEST);
    await expectEnd(context, 'in the smallest window');
    await writeShown(page, talk, 1);
    await expectEnd(context, 'a line in the smallest window');
    await resizeWindow(app.electron, page, { width, height });
    await expectEnd(context, 'in the full window again');
  });

const offerUnseenEnd = (context: FarmContext): Promise<void> =>
  withLiveTalk(context, async () => {
    const { page, step } = context;
    for (const delta of WHEEL_STEPS) {
      await feed(page).hover();
      await page.mouse.wheel(0, delta);
      const { missing, isOffered } = await shown(page);
      step(`scrolled up: ${String(missing)} px missing, offered: ${String(isOffered)}`);
      assert.equal(isOffered, missing > MOST_UNSEEN, `${String(missing)} px are missing`);
    }
  });

export const followEnds = async (context: FarmContext): Promise<void> => {
  const { check } = context;
  await check.attempt('7 a return with a few new lines shows the end and follows it', () =>
    assertNoWrites(context, () => returnToEnd(context)),
  );
  await check.attempt('7 the end stays shown in every size of the feed', () =>
    assertNoWrites(context, () => keepEndInEverySize(context)),
  );
  await check.attempt('7 an unseen end is always offered', () =>
    assertNoWrites(context, () => offerUnseenEnd(context)),
  );
};
