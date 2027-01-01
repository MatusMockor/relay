import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { LAUNCHER, SOURCES } from '../app/names';
import { openAllAgents } from '../app/places';
import { closeLayers } from '../app/layers';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import { assertNoWrites, expectHermes, expectPaperclip, expectThread } from './expect-writes';
import {
  NEW_WORK,
  newWorkDialog,
  openNewWork,
  startButton,
  tile,
  workText,
} from './new-work-dialog';
import type { WorkContext } from './work-context';
import { SENT } from './work-texts';
import { composer, main, openRunsOf, WORK } from './work-view';
import { COMPANY, PAUSED_AGENT, PROFILE, READY_AGENT } from './work-world';

const PROJECT = 'Ukážkový projekt';

const pickAgent = async (dialog: Locator, name: string): Promise<void> => {
  await dialog.getByLabel(NEW_WORK.company, { exact: true }).selectOption({ label: COMPANY });
  await dialog.getByLabel(NEW_WORK.agent, { exact: true }).selectOption({ label: name });
};

const giveTask = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await openRunsOf(page, SOURCES.paperclip);
  const dialog = await openNewWork(page);
  assert.ok(await tile(dialog, SOURCES.paperclip).isChecked(), 'the current source is chosen');
  await assertNoWrites(context, async () => {
    await pickAgent(dialog, `${PAUSED_AGENT.name} (pozastavený)`);
    await dialog.getByText(NEW_WORK.paused).waitFor();
    await pickAgent(dialog, READY_AGENT.name);
    await workText(dialog).fill(SENT.task);
    await workText(dialog).press('Enter');
    await takeThemed(context, 'new paperclip task');
  });
  await workText(dialog).fill(SENT.task);
  const count = agents.paperclip.issues.length;
  await expectPaperclip(context, 1, async () => {
    await page.keyboard.press('Control+Enter');
    await page.keyboard.press('Control+Enter');
  });
  const made = agents.paperclip.issues.slice(count);
  assert.equal(made.length, 1);
  assert.equal(made[0]?.assigneeAgentId, READY_AGENT.id);
  await dialog.waitFor({ state: 'detached' });
  await main(page).getByText(SENT.task).first().waitFor();
};

const loseTask = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await openRunsOf(page, SOURCES.paperclip);
  const dialog = await openNewWork(page);
  await pickAgent(dialog, READY_AGENT.name);
  await workText(dialog).fill(SENT.lostTask);
  agents.paperclip.lostWrites = 'done';
  await expectPaperclip(context, 1, () => startButton(dialog, NEW_WORK.task).dblclick());
  agents.paperclip.recover();
  await dialog.getByText(NEW_WORK.unsure).waitFor();
  await takeThemed(context, 'new task uncertain');
  await assertNoWrites(context, async () => {
    await dialog.getByRole('button', { name: WORK.check, exact: true }).click();
    await dialog.getByText(NEW_WORK.found).waitFor();
    await dialog.getByRole('listitem').filter({ hasText: SENT.lostTask }).waitFor();
  });
  const made = agents.paperclip.issues.filter(({ description }) => description === SENT.lostTask);
  assert.equal(made.length, 1);
  await dialog.getByRole('button', { name: 'Vzniklo, zahodiť text' }).click();
  await closeLayers(page);
};

const startTalk = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await openRunsOf(page, SOURCES.hermes);
  const dialog = await openNewWork(page);
  await dialog.getByLabel(NEW_WORK.profile, { exact: true }).selectOption({ label: PROFILE.label });
  await workText(dialog).fill(SENT.talk);
  await takeThemed(context, 'new hermes conversation');
  await expectHermes(context, ['session.create', 'prompt.submit'], () =>
    startButton(dialog, NEW_WORK.talk).dblclick(),
  );
  await dialog.waitFor({ state: 'detached' });
  await composer(page, WORK.hermesField).waitFor();
  const talk = agents.hermes.conversations.at(-1);
  const asked = talk?.rows.filter(({ role }) => role === 'user').map(({ text }) => text);
  assert.deepEqual(asked, [SENT.talk]);
  assert.equal(talk?.profile, PROFILE.id);
  talk.writes('Plná záloha obsahuje všetko.');
  await main(page).getByText('Plná záloha obsahuje všetko.').waitFor();
  talk.completes();
};

const pickProject = async (dialog: Locator): Promise<void> => {
  const project = dialog.getByRole('combobox', { name: LAUNCHER.project, exact: true });
  const change = dialog.getByRole('button', { name: LAUNCHER.change, exact: true });
  await change.or(project).first().waitFor();
  if (await change.isVisible()) {
    await change.click();
  }
  await project.click();
  await project.fill(PROJECT);
  await dialog.getByRole('option', { name: PROJECT }).click();
};

const startThread = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await openAllAgents(page);
  const dialog = await openNewWork(page);
  await tile(dialog, SOURCES.t3).click();
  await pickProject(dialog);
  await workText(dialog).fill(SENT.thread);
  await takeThemed(context, 'new t3 code thread');
  const count = agents.launcher.threads.length;
  await expectThread(context, async () => {
    await startButton(dialog, NEW_WORK.thread).dblclick();
    await dialog.getByRole('button', { name: 'Otvoriť vlákno' }).waitFor();
  });
  assert.equal(agents.launcher.threads.length, count + 1);
  assert.ok(agents.launcher.threads.at(-1)?.message?.includes(SENT.thread));
  await closeLayers(page);
};

const rememberChoice = async ({ page }: WorkContext): Promise<void> => {
  await openAllAgents(page);
  const dialog = await openNewWork(page);
  const isLastChosen = await eventually(() => tile(dialog, SOURCES.t3).isChecked(), Boolean);
  assert.ok(isLastChosen, 'the last used source is chosen');
  await closeLayers(page);
  assert.equal(await newWorkDialog(page).count(), 0);
};

export const giveNewWork = async (context: WorkContext): Promise<void> => {
  const { agents, check } = context;
  await check.attempt('a new task is created once and opens', () => giveTask(context));
  await check.attempt('a new task with a lost answer is checked, not repeated', () =>
    loseTask(context),
  );
  agents.paperclip.recover();
  await check.attempt('a new conversation starts once and opens', () => startTalk(context));
  await check.attempt('typed work starts one T3 Code thread', () => startThread(context));
  await check.attempt('the last used source is offered first', () => rememberChoice(context));
};
