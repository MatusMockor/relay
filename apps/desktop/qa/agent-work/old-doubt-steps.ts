import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { SOURCES } from '../app/names';
import { openAllAgents, waitForStart } from '../app/places';
import { closeSettings, openSettings } from '../app/settings';
import { movePaperclip } from '../app/source-forms';
import { takeThemed } from '../capture/themed-shots';
import { assertNoWrites, expectPaperclip } from './expect-writes';
import { leaveUnsureTask, sentTasks } from './kept-task-steps';
import { NEW_WORK, newWorkDialog, openNewWork, startButton, workText } from './new-work-dialog';
import { commentsWith } from './task-reply-steps';
import { sentWith } from './unsure-reply-steps';
import type { WorkContext } from './work-context';
import { SENT, TASKS } from './work-texts';
import { agentField, composer, main, openWork, WORK, workButton } from './work-view';

const WEEK_MS = 7 * 24 * 60 * 60 * 1_000;
const NEW_WORK_DRAFT = 'relay.new-work.draft';
const ELSEWHERE = 'Správa patrí inému nastaveniu zdroja';
const NEW_ADDRESS = 'Zdroj má medzitým inú adresu. Správa pôjde na tú novú.';

const ageUnsureTask = (page: Page): Promise<void> =>
  page.evaluate(
    ({ key, age }) => {
      const draft = JSON.parse(localStorage.getItem(key) ?? '') as { attempt: { sentAt: string } };
      draft.attempt.sentAt = new Date(Date.parse(draft.attempt.sentAt) - age).toISOString();
      localStorage.setItem(key, JSON.stringify(draft));
    },
    { key: NEW_WORK_DRAFT, age: WEEK_MS },
  );

const leaveUnsureReply = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await openWork(page, SOURCES.paperclip, TASKS.reply);
  await composer(page, agentField()).fill(SENT.otherSetup);
  agents.paperclip.lostWrites = 'undone';
  await expectPaperclip(context, 1, () => workButton(page, WORK.send).click());
  agents.paperclip.recover();
  await main(page).getByText(WORK.unsure).waitFor();
};

export const leaveOldDoubts = async (context: WorkContext): Promise<void> => {
  const { agents, check, page } = context;
  await check.attempt('a message without an answer waits for another setup', () =>
    leaveUnsureReply(context),
  );
  agents.paperclip.recover();
  await check.attempt('a new task without an answer grows a week old', async () => {
    await leaveUnsureTask(context, SENT.expiredTask);
    await ageUnsureTask(page);
  });
  agents.paperclip.recover();
};

const orderExpired = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  await openAllAgents(page);
  const dialog = await openNewWork(page);
  await assertNoWrites(context, async () => {
    await dialog.getByText(NEW_WORK.expired).waitFor();
    for (const name of [WORK.again, WORK.check]) {
      assert.equal(await dialog.getByRole('button', { name, exact: true }).count(), 0, name);
    }
    await takeThemed(context, 'expired task');
    await dialog.getByRole('button', { name: NEW_WORK.overview, exact: true }).click();
    await newWorkDialog(page).waitFor({ state: 'detached' });
    await openNewWork(page);
    assert.equal(await workText(dialog).inputValue(), SENT.expiredTask);
    await dialog.getByRole('button', { name: NEW_WORK.anew, exact: true }).click();
    await startButton(dialog, NEW_WORK.task).waitFor();
  });
  await expectPaperclip(context, 1, () => startButton(dialog, NEW_WORK.task).dblclick());
  await dialog.waitFor({ state: 'detached' });
  const keys = sentTasks(context, SENT.expiredTask).map((sent) => sent?.idempotencyKey);
  assert.equal(keys.length, 2);
  assert.equal(new Set(keys).size, 2, 'the new order has its own key');
};

const replyElsewhere = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await assertNoWrites(context, async () => {
    const other = agents.paperclip.url.replace('127.0.0.1', 'localhost');
    await movePaperclip(await openSettings(page, 'paperclip'), other);
    await closeSettings(page);
    await openWork(page, SOURCES.paperclip, TASKS.reply);
    await main(page).getByText(ELSEWHERE).waitFor();
    assert.equal(await composer(page, agentField()).inputValue(), SENT.otherSetup);
    assert.equal(await workButton(page, WORK.again).count(), 0);
    await takeThemed(context, 'message of another setup');
    await workButton(page, WORK.anew).click();
    await main(page).getByText(ELSEWHERE).waitFor({ state: 'detached' });
    assert.ok(await workButton(page, WORK.send).isDisabled(), 'the new setup is read first');
    await main(page).getByRole('alert').getByText(NEW_ADDRESS).waitFor();
    await takeThemed(context, 'message to a new address');
    await workButton(page, WORK.seen).click();
  });
  await expectPaperclip(context, 1, () => workButton(page, WORK.send).click());
  const keys = sentWith(context, SENT.otherSetup).map((sent) => sent?.key);
  assert.equal(keys.length, 2);
  assert.equal(new Set(keys).size, 2, 'the message to the new setup has its own key');
  assert.equal(commentsWith(context, SENT.otherSetup).length, 1);
};

export const findOldDoubts = async (context: WorkContext): Promise<void> => {
  const { check, page } = context;
  await waitForStart(page);
  await check.attempt('a task older than its key is only ordered as a new one', () =>
    orderExpired(context),
  );
  await check.attempt('an uncertain message never goes to another setup', () =>
    replyElsewhere(context),
  );
};
