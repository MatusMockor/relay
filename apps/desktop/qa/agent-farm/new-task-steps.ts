import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { assertNoWrites, expectPaperclip } from '../agent-work/expect-writes';
import {
  NEW_WORK,
  newWorkDialog,
  openNewWork,
  startButton,
  tile,
  workText,
} from '../agent-work/new-work-dialog';
import { main, side } from '../agent-work/work-view';
import { COMPANY, PROFILE, READY_AGENT } from '../agent-work/work-world';
import { closeLayers } from '../app/layers';
import { AGENTS, SOURCES } from '../app/names';
import { openNext } from '../app/places';
import { takeInEverySize } from '../capture/small-window-shots';
import type { FarmContext } from './farm-context';
import { openRow } from './farm-acts';
import { TYPED, WAITING } from './farm-texts';
import { button, FARM } from './farm-view';
import { TEAM } from './farm-world';
import { stockWaiting } from './farm-waiting';

const agentPicker = (dialog: Locator): Locator =>
  dialog.getByRole('combobox', { name: NEW_WORK.agent, exact: true });

const chooseCompany = (dialog: Locator): Promise<readonly string[]> =>
  dialog.getByLabel(NEW_WORK.company, { exact: true }).selectOption({ label: COMPANY });

const filterAgents = async (context: FarmContext, text: string): Promise<Locator> => {
  const { page } = context;
  const picker = agentPicker(newWorkDialog(page));
  if ((await picker.getAttribute('aria-expanded')) !== 'true') {
    await picker.click();
  }
  await picker.fill(text);
  return page.getByRole('option').filter({ hasText: new RegExp(text, 'i') });
};

const openAnywhere = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await openNext(page);
  const dialog = await openNewWork(page);
  await closeLayers(page);
  await dialog.waitFor({ state: 'detached' });
  await page.keyboard.press('Control+Shift+N');
  await dialog.waitFor();
  await takeInEverySize(context, '13 new work');
};

const pickAgentByTyping = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  const dialog = newWorkDialog(page);
  await tile(dialog, SOURCES.paperclip).click();
  await chooseCompany(dialog);
  const paused = await filterAgents(context, TEAM.paused.name);
  await paused.first().waitFor();
  assert.equal(await paused.count(), 1, 'typing filters the agents');
  const text = await paused.first().innerText();
  assert.ok(text.includes('Vývoj') && /pozastaven/i.test(text), text);
  await takeInEverySize(context, '13 agent picker');
  const designer = await filterAgents(context, TEAM.designer.name);
  await designer.first().click();
  assert.equal(await agentPicker(dialog).inputValue(), TEAM.designer.name);
};

const giveTask = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  const dialog = newWorkDialog(page);
  await workText(dialog).fill(TYPED.task);
  await expectPaperclip(context, 1, () => startButton(dialog, NEW_WORK.task).dblclick());
  await dialog.waitFor({ state: 'detached' });
  assert.equal(agents.paperclip.issues.at(-1)?.assigneeAgentId, TEAM.designer.id);
};

const offerLastUsed = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await openNext(page);
  const dialog = await openNewWork(page);
  await tile(dialog, SOURCES.paperclip).click();
  const picker = agentPicker(dialog);
  await picker.click();
  const list = (await picker.getAttribute('aria-controls')) ?? '';
  const first = page.locator(`[id="${list}"]`).getByRole('option').first();
  await first.waitFor();
  assert.ok((await first.innerText()).includes(TEAM.designer.name), 'the last used agent is first');
};

const continueWithAgent = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await openRow(page, SOURCES.paperclip, WAITING.colors);
  const again = button(side(page), FARM.nextTask).or(button(main(page), FARM.nextTask));
  await again.first().click();
  const dialog = newWorkDialog(page);
  await dialog.waitFor();
  assert.ok(await tile(dialog, SOURCES.paperclip).isChecked());
  assert.equal(await agentPicker(dialog).inputValue(), READY_AGENT.name);
  await closeLayers(page);
  await openRow(page, SOURCES.hermes, WAITING.cleaning);
  await button(side(page), FARM.newTalk).click();
  await dialog.waitFor();
  const profile = dialog.getByLabel(NEW_WORK.profile, { exact: true });
  assert.equal(await profile.inputValue(), PROFILE.id);
};

const surviveSlowSource = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  agents.hermes.setReachable(false);
  try {
    await openNext(page);
    const dialog = await openNewWork(page);
    await tile(dialog, SOURCES.paperclip).click();
    await dialog
      .getByRole('combobox', { name: NEW_WORK.agent, exact: true, disabled: false })
      .waitFor();
    await takeInEverySize(context, '13 one source is offline');
  } finally {
    agents.hermes.setReachable(true);
  }
};

const losePerson = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  const team = agents.paperclip.companies[0]?.agents ?? [];
  await openNext(page);
  const dialog = await openNewWork(page);
  await tile(dialog, SOURCES.paperclip).click();
  await chooseCompany(dialog);
  await (await filterAgents(context, TEAM.leaving.name)).first().click();
  await workText(dialog).fill(TYPED.vanished);
  await closeLayers(page);
  const index = team.findIndex(({ id }) => id === TEAM.leaving.id);
  const removed = team.splice(index, 1);
  try {
    await openNewWork(page);
    await dialog.getByText(/Vyber znova, komu má ísť/).waitFor();
    assert.equal(await workText(dialog).inputValue(), TYPED.vanished);
    assert.equal(await startButton(dialog, NEW_WORK.task).count(), 0, 'nobody is chosen silently');
    await takeInEverySize(context, '13 recipient vanished');
    await workText(dialog).fill('');
  } finally {
    team.push(...removed);
  }
};

export const giveWorkAnywhere = async (context: FarmContext): Promise<void> => {
  const { agents, check, page } = context;
  stockWaiting(agents);
  await check.attempt(`13 ${AGENTS.newWork} opens from Na rade and by its shortcut`, () =>
    assertNoWrites(context, () => openAnywhere(context)),
  );
  await check.attempt('13 an agent is found by typing and shows its role and state', () =>
    assertNoWrites(context, () => pickAgentByTyping(context)),
  );
  await check.attempt('13 the task goes to the chosen agent once', () => giveTask(context));
  const steps: readonly (readonly [string, (step: FarmContext) => Promise<void>])[] = [
    ['13 the last used agent is first', offerLastUsed],
    ['13 an opened run offers work for the same recipient', continueWithAgent],
    ['13 an offline source does not block the other one', surviveSlowSource],
    ['13 a vanished recipient is chosen again by the owner', losePerson],
  ];
  for (const [label, step] of steps) {
    await closeLayers(page);
    await check.attempt(label, () => assertNoWrites(context, () => step(context)));
  }
  await closeLayers(page);
};
