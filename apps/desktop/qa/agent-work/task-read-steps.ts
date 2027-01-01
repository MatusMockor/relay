import assert from 'node:assert/strict';
import { SOURCES } from '../app/names';
import { takeThemed } from '../capture/themed-shots';
import { assertNoWrites } from './expect-writes';
import type { WorkContext } from './work-context';
import { ASKED, REVIEW, TASKS } from './work-texts';
import { main, openedTitle, openWork, side, WORK, workButton } from './work-view';
import { COMPANY, READY_AGENT } from './work-world';

const readFeed = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  await openWork(page, SOURCES.paperclip, TASKS.review);
  for (const text of [REVIEW.assignment, REVIEW.comment, REVIEW.raw]) {
    await main(page).getByText(text).first().waitFor();
  }
  await main(page).getByRole('cell', { name: 'Druhý' }).waitFor();
  assert.equal(await main(page).locator('[data-raw]').count(), 0, 'raw HTML is not rendered');
  assert.equal(await main(page).locator('img[src^="http"]').count(), 0, 'no remote image loads');
  for (const text of ['ACM-2', COMPANY, READY_AGENT.name]) {
    await side(page).getByText(text).first().waitFor();
  }
  await takeThemed(context, 'paperclip task');
};

const readDocument = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  await workButton(page, `Otvoriť celé: ${REVIEW.document}`).click();
  const end = main(page).getByText(REVIEW.deep);
  await end.scrollIntoViewIfNeeded();
  await end.waitFor();
  await takeThemed(context, 'paperclip document');
  await page.keyboard.press('Escape');
  await end.waitFor({ state: 'detached' });
  await openedTitle(page, TASKS.review).waitFor();
};

const followLink = async ({ page }: WorkContext): Promise<void> => {
  await main(page).getByRole('button', { name: REVIEW.linked }).first().click();
  await openedTitle(page, TASKS.approve).waitFor();
  await page.getByRole('button', { name: 'Späť', exact: true }).first().click();
  await openedTitle(page, TASKS.review).waitFor();
};

export const readTasks = async (context: WorkContext): Promise<void> => {
  const { check, guard, page } = context;
  await check.attempt('a task shows its assignment, comments, documents and detail', () =>
    assertNoWrites(context, () => readFeed(context)),
  );
  await check.attempt('a document opens whole and Escape returns to the task', () =>
    readDocument(context),
  );
  await check.attempt('a link to another task opens it in Relay', () => followLink(context));
  await check.attempt('an unknown request says where to solve it', async () => {
    await openWork(page, SOURCES.paperclip, ASKED.elsewhere, TASKS.elsewhere);
    await main(page).getByText(ASKED.elsewhere).first().waitFor();
    await main(page).getByText(WORK.solveThere).first().waitFor();
    await context.screenshot('paperclip unknown request');
  });
  await check.attempt('reading contacted only the connected servers', async () => {
    assert.deepEqual(await guard.blocked(), []);
  });
};
