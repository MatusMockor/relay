import assert from 'node:assert/strict';
import { holdKey } from '../app/held-key';
import { AGENTS, SOURCES } from '../app/names';
import { nextRow } from '../app/next-list';
import { openAllAgents, openNext } from '../app/places';
import { foundAnywhere, openSearch } from '../app/search';
import { T3_WEB } from '../app/source-forms';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import { assertNoWrites } from './expect-writes';
import type { WorkContext } from './work-context';
import { TALKS, TASKS } from './work-texts';
import { openedTitle, openRunsOf, runRow, selectedRow, side, workButton } from './work-view';

const SETTLE_MS = 1_000;
const T3_RUN = 'Oprava exportu faktúr';

const selectOnly = async ({ page }: WorkContext, title: string): Promise<void> => {
  await runRow(page, title).click();
  await selectedRow(page, title).waitFor();
  await page.waitForTimeout(SETTLE_MS);
  assert.equal(await openedTitle(page, title).count(), 0, 'a click only selects');
};

const openFromPanel = async (context: WorkContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('a click selects a task and the panel offers to open it', async () => {
    await openAllAgents(page);
    await workButton(page, AGENTS.newWork).waitFor();
    await selectOnly(context, TASKS.review);
    await side(page).getByRole('button', { name: AGENTS.open, exact: true }).waitFor();
    await takeThemed(context, 'agents list with a task');
  });
  await check.attempt('the panel opens the task and Escape returns to its row', async () => {
    await side(page).getByRole('button', { name: AGENTS.open, exact: true }).click();
    await openedTitle(page, TASKS.review).waitFor();
    await page.keyboard.press('Escape');
    await selectedRow(page, TASKS.review).waitFor();
  });
};

const openFromList = async (context: WorkContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('a double click opens and the back button returns to the row', async () => {
    await runRow(page, TALKS.live).dblclick();
    await openedTitle(page, TALKS.live).waitFor();
    await page.getByRole('button', { name: 'Späť', exact: true }).first().click();
    await selectedRow(page, TALKS.live).waitFor();
    await page.getByRole('button', { name: 'Dopredu', exact: true }).click();
    await openedTitle(page, TALKS.live).waitFor();
    await page.keyboard.press('Escape');
    await selectedRow(page, TALKS.live).waitFor();
  });
  await check.attempt('a held Enter opens the run and writes nothing', () =>
    assertNoWrites(context, async () => {
      await openRunsOf(page, SOURCES.paperclip);
      await selectOnly(context, TASKS.review);
      await holdKey(page, 'Enter');
      await openedTitle(page, TASKS.review).waitFor();
    }),
  );
};

const openElsewhere = async (context: WorkContext): Promise<void> => {
  const { check, guard, page } = context;
  await check.attempt('a T3 Code run still opens in T3 Code', async () => {
    const opened = async () =>
      (await guard.opened()).filter((url) => url.startsWith(T3_WEB)).length;
    const before = await opened();
    await openAllAgents(page);
    await selectOnly(context, T3_RUN);
    await side(page)
      .getByRole('button', { name: AGENTS.openIn(SOURCES.t3) })
      .waitFor();
    await runRow(page, T3_RUN).dblclick();
    assert.equal(await eventually(opened, (count) => count > before), before + 1);
    await selectedRow(page, T3_RUN).waitFor();
  });
  await check.attempt('Na rade opens a task inside Relay', async () => {
    await openNext(page);
    await nextRow(page, TASKS.approve).click();
    await page.keyboard.press('Enter');
    await openedTitle(page, TASKS.approve).waitFor();
    await page.keyboard.press('Escape');
    await nextRow(page, TASKS.approve).waitFor();
  });
  await check.attempt('the search opens a conversation inside Relay', async () => {
    await openNext(page);
    await openSearch(page, TALKS.live);
    await foundAnywhere(page, TALKS.live).click();
    await openedTitle(page, TALKS.live).waitFor();
  });
};

export const openRuns = async (context: WorkContext): Promise<void> => {
  await openFromPanel(context);
  await openFromList(context);
  await openElsewhere(context);
};
