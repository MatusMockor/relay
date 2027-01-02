import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { assertNoWrites } from '../agent-work/expect-writes';
import { main, openedTitle, waitingBar, workButton, WORK } from '../agent-work/work-view';
import { SOURCES } from '../app/names';
import { takeInEverySize } from '../capture/small-window-shots';
import { eventually } from '../greenmail/eventually';
import type { FarmContext } from './farm-context';
import { ENDED, WAITING } from './farm-texts';
import {
  agentGroup,
  assertRowHides,
  assertRowSays,
  FARM,
  rowIn,
  rowsIn,
  rowText,
  showAgentsList,
} from './farm-view';
import { openRow, talkCalled } from './farm-acts';
import { openRunsOf } from '../agent-work/work-view';
import { stockWaiting } from './farm-waiting';

const ENDINGS: readonly (readonly [title: string, label: string])[] = [
  [ENDED.cancelled, 'Zastavené'],
  [ENDED.interrupted, 'Prerušené'],
  [ENDED.idle, 'Bez práce'],
  [ENDED.t3Cancelled, 'Zrušené'],
];

const dotOf = (context: FarmContext, title: string): Promise<string> =>
  rowIn(agentGroup(context.page, FARM.groups.done), title)
    .locator('.ag-dot')
    .evaluate((dot) => getComputedStyle(dot).backgroundColor);

const splitEndings = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await showAgentsList(page);
  const done = agentGroup(page, FARM.groups.done);
  for (const [title, label] of ENDINGS) {
    await assertRowSays(rowIn(done, title), label);
  }
  await assertRowHides(rowIn(done, ENDED.finished), /Zrušené|Prerušené|Zastavené|Bez práce/);
  const finished = await dotOf(context, ENDED.finished);
  for (const title of [ENDED.cancelled, ENDED.interrupted, ENDED.idle]) {
    assert.notEqual(await dotOf(context, title), finished, `${title} has a neutral dot`);
  }
  await takeInEverySize(context, '3 endings');
};

const COMMAND = 'grep -c chyba /var/log/zaloha.log';
const RESULT = JSON.stringify({ output: '0', exit_code: 1, error: null });

const stepState = async ({ page }: FarmContext): Promise<string> => {
  const details = workButton(page, WORK.details).last();
  if ((await details.count()) > 0) {
    await details.click();
  }
  const line = main(page).getByRole('listitem').filter({ hasText: COMMAND }).last();
  return rowText(line);
};

const keepCommandState = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  const talk = talkCalled(agents, ENDED.idle);
  await openRow(page, SOURCES.hermes, ENDED.idle);
  talk.submit(randomUUID(), 'Koľko chýb je v zázname?');
  talk.usesTool('terminal', COMMAND, RESULT);
  talk.writes('V zázname nie je žiadna chyba.');
  talk.completes();
  await main(page).getByText('V zázname nie je žiadna chyba.').first().waitFor();
  const live = await stepState(context);
  await page.keyboard.press('Escape');
  await openRow(page, SOURCES.hermes, ENDED.idle);
  await main(page).getByText('V zázname nie je žiadna chyba.').first().waitFor();
  assert.equal(await stepState(context), live, 'the step looks the same after reopening');
};

const agreeWithList = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  const talk = talkCalled(agents, ENDED.idle);
  await openRow(page, SOURCES.hermes, ENDED.idle);
  talk.submit(randomUUID(), 'Vyčisti dočasné súbory.');
  talk.asksPermission('rm -rf /tmp/docasne', 'Zmaže dočasné súbory.');
  await waitingBar(page).getByText('rm -rf /tmp/docasne').waitFor();
  const changedAt = Date.now();
  await page.keyboard.press('Escape');
  const row = rowIn(agentGroup(page, FARM.groups.waiting), ENDED.idle);
  await eventually(
    () => row.count(),
    (count) => count > 0,
    5_000,
  );
  assert.equal(await row.count(), 1, 'the list knows about the change at once');
  context.step(`the list agreed after ${String(Date.now() - changedAt)} ms`);
  talk.completes('interrupted');
  talk.lastActiveAt = Date.now() / 1_000 - 85 * 60;
};

export const readEndings = async (context: FarmContext): Promise<void> => {
  const { agents, check, page } = context;
  stockWaiting(agents);
  await check.attempt('3 every ending has its own word and a neutral dot', () =>
    assertNoWrites(context, () => splitEndings(context)),
  );
  await check.attempt('3 a conversation with a failed last turn is failed in the list', () =>
    assertRowSays(rowIn(agentGroup(page, FARM.groups.failed), ENDED.hermesFailed), 'Zlyhalo'),
  );
  await check.attempt('3 a command with a non-zero code looks the same live and reopened', () =>
    assertNoWrites(context, () => keepCommandState(context)),
  );
  await check.attempt('3 the open run and the list never contradict', () =>
    assertNoWrites(context, async () => {
      await openRunsOf(page, SOURCES.hermes);
      await rowsIn(main(page)).first().waitFor();
      await agreeWithList(context);
    }),
  );
  await openedTitle(page, WAITING.prices).waitFor({ state: 'detached' });
};
