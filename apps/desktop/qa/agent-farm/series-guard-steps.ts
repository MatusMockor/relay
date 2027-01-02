import assert from 'node:assert/strict';
import { assertNoWrites, expectPaperclip } from '../agent-work/expect-writes';
import {
  agentField,
  composer,
  main,
  settleUnsure,
  waitingBar,
  WORK,
  workButton,
} from '../agent-work/work-view';
import { takeInEverySize } from '../capture/small-window-shots';
import { deskIssue, BOARD } from '../agents/paperclip/paperclip-issue';
import { COMPANY_ID } from '@relay/agent-overview/testing';
import type { FarmContext } from './farm-context';
import { taskCalled } from './farm-acts';
import { IN_ORDER, TYPED, WAITING } from './farm-texts';
import { button, FARM, reread, showNext } from './farm-view';
import { stockWaiting } from './farm-waiting';
import { openedNow, seriesPlace, skip, waitUntilOpened } from './series-view';

const STAY_MS = 3_000;
const LATE = 'Kontrola neskorého doplnku';

const begin = async ({ agents, page }: FarmContext): Promise<void> => {
  stockWaiting(agents);
  await showNext(page);
  await main(page).getByRole('button', { name: FARM.startSeries }).click();
  await waitUntilOpened(page, WAITING.prices, IN_ORDER);
};

const end = async ({ page }: FarmContext): Promise<void> => {
  await button(main(page), FARM.endSeries).click();
  await button(main(page), FARM.endSeries).waitFor({ state: 'detached' });
};

const assertStays = async ({ page }: FarmContext, title: string): Promise<void> => {
  await page.waitForTimeout(STAY_MS);
  assert.equal(await openedNow(page, IN_ORDER), title, 'the view stays where it is');
};

const doubleClick = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await begin(context);
  const [write] = await expectPaperclip(context, 1, () =>
    workButton(page, WORK.approve).dblclick(),
  );
  assert.ok(write?.path.endsWith(taskCalled(agents, WAITING.prices).id));
  await waitUntilOpened(page, WAITING.letter, IN_ORDER);
  assert.equal(taskCalled(agents, WAITING.letter).status, 'in_review');
};

const pressAcrossMove = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  const approve = workButton(page, WORK.approve);
  await approve.waitFor();
  const box = await approve.boundingBox();
  assert.ok(box !== null);
  await expectPaperclip(context, 1, async () => {
    await approve.click();
    await page.mouse.down();
    await waitUntilOpened(page, WAITING.colors, IN_ORDER);
    await page.mouse.up();
  });
  assert.equal(taskCalled(agents, WAITING.colors).interactions[0]?.status, 'pending');
};

const keepUnsent = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await end(context);
  await begin(context);
  await composer(page, agentField()).fill(TYPED.unsent);
  await expectPaperclip(context, 1, () => workButton(page, WORK.approve).click());
  await assertStays(context, WAITING.prices);
  await composer(page, agentField()).fill('');
};

const keepUncertain = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await end(context);
  await begin(context);
  agents.paperclip.lostWrites = 'done';
  await expectPaperclip(context, 1, () => workButton(page, WORK.approve).click());
  await main(page).getByText(WORK.unsure).or(waitingBar(page)).first().waitFor();
  await assertStays(context, WAITING.prices);
  await takeInEverySize(context, '4 series uncertain');
  agents.paperclip.recover();
  await assertNoWrites(context, () => settleUnsure(page));
};

const announceNew = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await end(context);
  await begin(context);
  agents.paperclip.issues.push(
    deskIssue({
      companyId: COMPANY_ID,
      identifier: 'ACM-39',
      title: LATE,
      status: 'in_review',
      assigneeUserId: BOARD,
    }),
  );
  await reread(page);
  await main(page)
    .getByText(/Pribudl[ao] 1|Pribudli 1/)
    .waitFor();
  await seriesPlace(page, 1, IN_ORDER.length).waitFor();
  await skip(page).click();
  await waitUntilOpened(page, WAITING.letter, IN_ORDER);
  await end(context);
  agents.paperclip.issues.splice(
    agents.paperclip.issues.findIndex(({ title }) => title === LATE),
    1,
  );
};

export const guardSeries = async (context: FarmContext): Promise<void> => {
  const { agents, check } = context;
  await check.attempt('4 a double click decides once and never the next run', () =>
    doubleClick(context),
  );
  await check.attempt('4 a press that began before the move does nothing', () =>
    pressAcrossMove(context),
  );
  await check.attempt('4 an unsent text stops the automatic move', () => keepUnsent(context));
  await check.attempt('4 an uncertain decision stops the automatic move', () =>
    keepUncertain(context),
  );
  agents.paperclip.recover();
  await check.attempt('4 new waiting runs are announced and wait for the end', () =>
    assertNoWrites(context, () => announceNew(context)),
  );
};
