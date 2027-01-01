import assert from 'node:assert/strict';
import { parseJsonOrNull } from '@relay/local-runtime';
import { z } from 'zod';
import { SOURCES } from '../app/names';
import { takeThemed } from '../capture/themed-shots';
import { assertNoWrites, expectPaperclip } from './expect-writes';
import {
  NEW_WORK,
  newWorkDialog,
  openNewWork,
  pickAgent,
  startButton,
  workText,
} from './new-work-dialog';
import type { WorkContext } from './work-context';
import { SENT } from './work-texts';
import { main, openRunsOf, WORK } from './work-view';
import { READY_AGENT } from './work-world';

const SentTaskSchema = z.object({ description: z.string(), idempotencyKey: z.uuid() });

export const sentTasks = ({ agents }: WorkContext, text: string) =>
  agents.paperclip.writes
    .map(({ raw }) => SentTaskSchema.safeParse(parseJsonOrNull(raw)).data)
    .filter((sent) => sent?.description === text);

const madeTasks = ({ agents }: WorkContext, text: string) =>
  agents.paperclip.issues.filter(({ description }) => description === text);

export const leaveUnsureTask = async (context: WorkContext, text: string): Promise<void> => {
  const { agents, page } = context;
  await openRunsOf(page, SOURCES.paperclip);
  const dialog = await openNewWork(page);
  await pickAgent(dialog, READY_AGENT.name);
  await workText(dialog).fill(text);
  agents.paperclip.lostWrites = 'done';
  await expectPaperclip(context, 1, () => startButton(dialog, NEW_WORK.task).click());
  await dialog.getByText(NEW_WORK.unsure).waitFor();
  agents.paperclip.recover();
  await page.keyboard.press('Escape');
  await newWorkDialog(page).waitFor({ state: 'detached' });
  assert.equal(madeTasks(context, text).length, 1);
};

export const continueUnsureTask = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  await openRunsOf(page, SOURCES.paperclip);
  const made = madeTasks(context, SENT.keptTask).map(({ id }) => id);
  const dialog = await openNewWork(page);
  const again = dialog.getByRole('button', { name: WORK.again, exact: true });
  await assertNoWrites(context, async () => {
    await dialog.getByText(NEW_WORK.unsure).waitFor();
    assert.equal(await workText(dialog).inputValue(), SENT.keptTask);
    assert.equal(await again.count(), 0, 'a repeat waits for the check');
    await dialog.getByRole('button', { name: WORK.check, exact: true }).click();
    await again.waitFor();
    await takeThemed(context, 'uncertain task after the restart');
  });
  await expectPaperclip(context, 1, () => again.dblclick());
  await dialog.waitFor({ state: 'detached' });
  await main(page).getByText(SENT.keptTask).first().waitFor();
  const [first, second, ...others] = sentTasks(context, SENT.keptTask);
  assert.deepEqual(others, []);
  assert.ok(first !== undefined, 'the task was sent before the restart');
  assert.deepEqual(second, first, 'the repeat carries the same key');
  assert.equal(made.length, 1);
  assert.deepEqual(
    madeTasks(context, SENT.keptTask).map(({ id }) => id),
    made,
    'no second task',
  );
};
