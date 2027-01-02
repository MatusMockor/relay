import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { assertNoWrites } from '../agent-work/expect-writes';
import { main, side, workButton } from '../agent-work/work-view';
import { SOURCES } from '../app/names';
import { resizeWindow, SMALLEST } from '../app/window-size';
import { takeInEverySize } from '../capture/small-window-shots';
import { takeThemed } from '../capture/themed-shots';
import { readQaEnv } from '../config/qa-env';
import { eventually } from '../greenmail/eventually';
import type { FarmContext } from './farm-context';
import { openRow } from './farm-acts';
import { CONTENTS, WAITING } from './farm-texts';
import { button, FARM } from './farm-view';
import { stockWaiting } from './farm-waiting';

const MOST_LINES_PX = 70;
const SETTLE_MS = 500;

const block = (area: Locator, title: string): Locator =>
  area.getByRole('region', { name: new RegExp(`^${title}`) });

const feedOffset = (page: Page): Promise<number> =>
  main(page)
    .locator('.cm-list')
    .first()
    .evaluate((list) => list.scrollTop);

const sumUp = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await openRow(page, SOURCES.paperclip, WAITING.prices);
  const assignment = block(side(page), FARM.assignment);
  await assignment.getByText(CONTENTS.assignment).waitFor();
  const box = await assignment.locator('.aw-over-t').boundingBox();
  assert.ok((box?.height ?? 0) <= MOST_LINES_PX, 'the assignment takes at most three lines');
  await block(side(page), FARM.lastMessage).getByText(CONTENTS.lastWords).waitFor();
  const outputs = block(side(page), FARM.outputs).getByRole('listitem');
  const texts = await eventually(
    () => outputs.allInnerTexts(),
    (found) => found.length >= 2,
  );
  assert.ok(texts[0]?.includes(CONTENTS.report), `the newest is first: ${texts.join(' | ')}`);
  assert.ok(texts[1]?.includes(CONTENTS.oldReport));
  assert.ok(texts[0]?.includes('Dokument'), 'the kind is named');
  await takeInEverySize(context, '6 overview');
};

const scrollUp = async (page: Page): Promise<number> => {
  await main(page).getByText(CONTENTS.lastWords).first().hover();
  await page.mouse.wheel(0, -500);
  await page.waitForTimeout(SETTLE_MS);
  return feedOffset(page);
};

const assertBack = async (page: Page, place: number): Promise<void> => {
  await button(main(page), FARM.backToPlace).click();
  const offset = await eventually(
    () => feedOffset(page),
    (now) => Math.abs(now - place) < 60,
    5_000,
  );
  assert.ok(Math.abs(offset - place) < 60, `back at ${String(offset)}, left ${String(place)}`);
};

const jumpAndReturn = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  const place = await scrollUp(page);
  await block(side(page), FARM.lastMessage).getByRole('button').click();
  await main(page).getByText(CONTENTS.lastWords).first().waitFor();
  await button(main(page), FARM.backToPlace).waitFor();
  await takeInEverySize(context, '6 back to place');
  await assertBack(page, place);
};

const closeDocument = async ({ page }: FarmContext): Promise<void> => {
  const place = await scrollUp(page);
  await block(side(page), FARM.outputs)
    .getByRole('button', { name: new RegExp(CONTENTS.report) })
    .click();
  const document = page.getByRole('region', { name: CONTENTS.report });
  await document.waitFor();
  await page.keyboard.press('Escape');
  await document.waitFor({ state: 'detached' });
  await page.waitForTimeout(SETTLE_MS);
  const offset = await feedOffset(page);
  const isAtPlace = Math.abs(offset - place) < 60;
  assert.ok(
    isAtPlace || (await button(main(page), FARM.backToPlace).isVisible()),
    `a closed document left the feed at ${String(offset)}, read at ${String(place)}`,
  );
};

const readInNarrow = async (context: FarmContext): Promise<void> => {
  const { app, page } = context;
  const { QA_WINDOW_WIDTH: width, QA_WINDOW_HEIGHT: height } = readQaEnv();
  await resizeWindow(app.electron, page, SMALLEST);
  try {
    const line = main(page).getByRole('button', { name: /Zadanie.*Posledná správa/ });
    await line.waitFor();
    assert.equal(await line.getAttribute('aria-expanded'), 'false');
    await line.click();
    await block(main(page), FARM.assignment).getByText(CONTENTS.assignment).waitFor();
    await takeThemed(context, '6 narrow line opened');
    await line.click();
  } finally {
    await resizeWindow(app.electron, page, { width, height });
  }
};

const readHermes = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await openRow(page, SOURCES.hermes, WAITING.cleaning);
  await block(side(page), FARM.myLast).getByText(CONTENTS.question).waitFor();
  assert.equal(await workButton(page, FARM.assignment).count(), 0);
  await takeThemed(context, '6 hermes overview');
};

export const readOverview = async (context: FarmContext): Promise<void> => {
  const { agents, check } = context;
  stockWaiting(agents);
  const steps: readonly (readonly [string, (step: FarmContext) => Promise<void>])[] = [
    ['6 the panel has the assignment, the last message and the documents', sumUp],
    ['6 a jump offers the way back to the place', jumpAndReturn],
    ['6 a closed document returns to the place', closeDocument],
    ['6 a narrow window has the same in one line', readInNarrow],
    ['6 a Hermes conversation shows the last message of the owner', readHermes],
  ];
  for (const [label, step] of steps) {
    await check.attempt(label, () => assertNoWrites(context, () => step(context)));
  }
};
