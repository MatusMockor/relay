import assert from 'node:assert/strict';
import { SOURCES } from '../app/names';
import { openAllAgents, openSourcesPage, waitForStart } from '../app/places';
import { hideSource, showSource } from '../app/source-cards';
import { sidebarEntry } from '../app/sidebar';
import { eventually } from '../greenmail/eventually';
import { assertNoWrites } from './expect-writes';
import { continueUnsureTask, leaveUnsureTask } from './kept-task-steps';
import { continueUnsureFile, leaveUnsureFile } from './lost-file-steps';
import { openNewWork, workText } from './new-work-dialog';
import type { WorkContext } from './work-context';
import { KEPT, SENT, TALKS, TASKS } from './work-texts';
import { agentField, composer, openedTitle, openWork, WORK } from './work-view';

const QUIET_MS = 17_000;

const assertKept = async ({ page }: WorkContext): Promise<void> => {
  await openWork(page, SOURCES.paperclip, TASKS.review);
  assert.equal(await composer(page, agentField()).inputValue(), KEPT.paperclip);
  await openWork(page, SOURCES.hermes, TALKS.live);
  assert.equal(await composer(page, WORK.hermesField).inputValue(), KEPT.hermes);
  await openWork(page, SOURCES.hermes, TALKS.long);
  assert.equal(await composer(page, WORK.hermesField).inputValue(), '');
};

export const leaveTexts = async (context: WorkContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('unsent texts wait in their own runs', () =>
    assertNoWrites(context, async () => {
      await openWork(page, SOURCES.paperclip, TASKS.review);
      await composer(page, agentField()).fill(KEPT.paperclip);
      await openWork(page, SOURCES.hermes, TALKS.live);
      await composer(page, WORK.hermesField).fill(KEPT.hermes);
      await openAllAgents(page);
      await assertKept(context);
    }),
  );
  await check.attempt('a new task without an answer waits in the dialog', () =>
    leaveUnsureTask(context, SENT.keptTask),
  );
  context.agents.paperclip.recover();
  await check.attempt('a message with a file waits without an answer', () =>
    leaveUnsureFile(context),
  );
  context.agents.paperclip.recover();
};

const leaveAssignment = async ({ page }: WorkContext): Promise<void> => {
  await openAllAgents(page);
  const dialog = await openNewWork(page);
  await workText(dialog).fill(KEPT.newWork);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
};

const hideOpenRun = async (context: WorkContext): Promise<void> => {
  const { agents, guard, page } = context;
  await openWork(page, SOURCES.hermes, TALKS.live);
  await composer(page, WORK.hermesField).waitFor();
  await sidebarEntry(page, SOURCES.hermes).click({ button: 'right' });
  assert.ok(await guard.chooseFromMenu('Skryť zdroj'));
  await openedTitle(page, TALKS.live).waitFor({ state: 'detached' });
  await sidebarEntry(page, SOURCES.hermes).waitFor({ state: 'detached' });
  const connections = await eventually(
    () => Promise.resolve(agents.hermes.connections),
    (count) => count === 0,
  );
  assert.equal(connections, 0, 'the live connection is closed');
  const before = agents.hermes.calls.length + agents.hermes.paths.length;
  await page.waitForTimeout(QUIET_MS);
  assert.equal(agents.hermes.calls.length + agents.hermes.paths.length, before);
};

const hideAndShow = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  await hideOpenRun(context);
  await openSourcesPage(page);
  await showSource(page, SOURCES.hermes);
  await hideSource(page, SOURCES.paperclip);
  await showSource(page, SOURCES.paperclip);
  await assertKept(context);
};

export const findTexts = async (context: WorkContext): Promise<void> => {
  const { check, page } = context;
  await waitForStart(page);
  await check.attempt('unsent texts survive the restart and nothing is sent', () =>
    assertNoWrites(context, async () => {
      await assertKept(context);
      await context.screenshot('kept text after the restart');
    }),
  );
  await check.attempt('an uncertain task is sent again after the restart and stays one', () =>
    continueUnsureTask(context),
  );
  await check.attempt('a message asks for its file after the restart and arrives once', () =>
    continueUnsureFile(context),
  );
  await check.attempt('an unfinished assignment waits in the dialog', () =>
    assertNoWrites(context, () => leaveAssignment(context)),
  );
};

export const findAssignment = async (context: WorkContext): Promise<void> => {
  const { check, page } = context;
  await waitForStart(page);
  await check.attempt('an unfinished assignment survives the restart', async () => {
    await openAllAgents(page);
    const text = workText(await openNewWork(page));
    assert.equal(await text.inputValue(), KEPT.newWork);
    await page.keyboard.press('Escape');
  });
  await check.attempt('hiding a source closes its open run and keeps the text', () =>
    assertNoWrites(context, () => hideAndShow(context)),
  );
};
