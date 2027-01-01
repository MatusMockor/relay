import assert from 'node:assert/strict';
import { AGENTS, SOURCES } from '../app/names';
import { openAllAgents, openSourcesPage, waitForStart } from '../app/places';
import { hideSource, showSource } from '../app/source-cards';
import { sidebarEntry } from '../app/sidebar';
import { eventually } from '../greenmail/eventually';
import { assertNoWrites } from './expect-writes';
import { newWorkDialog } from './new-work-dialog';
import type { WorkContext } from './work-context';
import { KEPT, TALKS, TASKS } from './work-texts';
import { agentField, composer, openedTitle, openWork, WORK, workButton } from './work-view';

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
  await check.attempt('an unfinished assignment waits in the dialog', () =>
    assertNoWrites(context, async () => {
      await openAllAgents(page);
      await workButton(page, AGENTS.newWork).click();
      const dialog = newWorkDialog(page);
      await dialog.getByRole('textbox', { name: 'Zadanie' }).fill(KEPT.newWork);
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
    }),
  );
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
  await check.attempt('an unfinished assignment survives the restart', async () => {
    await openAllAgents(page);
    await workButton(page, AGENTS.newWork).click();
    const text = newWorkDialog(page).getByRole('textbox', { name: 'Zadanie' });
    await text.waitFor();
    assert.equal(await text.inputValue(), KEPT.newWork);
    await page.keyboard.press('Escape');
  });
  await check.attempt('hiding a source closes its open run and keeps the text', () =>
    assertNoWrites(context, () => hideAndShow(context)),
  );
};
