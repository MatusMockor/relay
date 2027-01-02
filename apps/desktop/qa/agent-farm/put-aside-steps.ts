import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { assertNoWrites, expectPaperclip } from '../agent-work/expect-writes';
import { main } from '../agent-work/work-view';
import { SOURCES } from '../app/names';
import { takeInEverySize } from '../capture/small-window-shots';
import { eventually } from '../greenmail/eventually';
import type { FarmContext } from './farm-context';
import { openRow, taskCalled } from './farm-acts';
import { FAILED, WAITING } from './farm-texts';
import { button, FARM, reread, rowIn, showNext, attention } from './farm-view';
import { stockWaiting } from './farm-waiting';

const SHELVED = /^Odložené \(\d+\)/;

const act = async ({ page }: FarmContext, title: string, name: string): Promise<void> => {
  const row = rowIn(attention(page), title);
  await row.click();
  await button(page.getByRole('main'), name)
    .or(button(page.getByRole('complementary'), name))
    .first()
    .click();
  await row.waitFor({ state: 'detached' });
};

const shelf = ({ page }: FarmContext): Locator =>
  page.getByRole('main').getByRole('button', { name: SHELVED });

const putAside = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await showNext(page);
  await act(context, WAITING.letter, FARM.postpone);
  await act(context, FAILED.timedOut, FARM.hide);
  assert.match(await shelf(context).innerText(), /\((1|2)\)/);
  await shelf(context).click();
  await page.getByText(WAITING.letter).first().waitFor();
  await takeInEverySize(context, '11 postponed');
};

const restore = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  for (const title of [WAITING.letter, FAILED.timedOut]) {
    await rowIn(page.getByRole('main'), title).click();
    await button(page.locator('body'), FARM.restore).click();
    await rowIn(attention(page), title).waitFor();
  }
  await shelf(context).waitFor({ state: 'detached' });
};

const undoAtOnce = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await act(context, WAITING.letter, FARM.postpone);
  await button(page.locator('body'), /^Späť/).last().click();
  await rowIn(attention(page), WAITING.letter).waitFor();
};

const comeBackChanged = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await showNext(page);
  await act(context, WAITING.manual, FARM.postpone);
  await reread(page);
  assert.equal(await rowIn(attention(page), WAITING.manual).count(), 0);
  taskCalled(agents, WAITING.manual).updatedAt = new Date().toISOString();
  await reread(page);
  await rowIn(attention(page), WAITING.manual).waitFor();
};

const retry = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  const task = taskCalled(agents, FAILED.timedOut);
  const failed = task.runs[0];
  await openRow(page, SOURCES.paperclip, FAILED.timedOut);
  await button(main(page), FARM.retry).waitFor();
  await takeInEverySize(context, '11 retry');
  const [write] = await expectPaperclip(context, 1, () =>
    button(main(page), FARM.retry).dblclick(),
  );
  assert.ok(write?.path.endsWith('/wakeup'), write?.path);
  const sent = JSON.parse(write?.raw ?? '{}') as { failedRunId?: string; reason?: string };
  assert.deepEqual(sent.failedRunId, failed?.id);
  assert.equal(sent.reason, 'retry_failed_run');
  await eventually(
    () => button(main(page), FARM.retry).count(),
    (count) => count === 0,
  );
  assert.equal(task.runs.filter(({ status }) => status === 'running').length, 1);
};

const refuseRetry = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await openRow(page, SOURCES.paperclip, FAILED.reassigned);
  const again = button(main(page), FARM.retry);
  if ((await again.count()) === 0) {
    context.step('a reassigned task offers no retry');
    return;
  }
  await expectPaperclip(context, 1, () => again.click());
  const words = await main(page).innerText();
  assert.ok(!/no longer assigned|409/.test(words), 'the refusal is in plain Slovak');
  assert.match(words, /nepodaril|nedá|odmiet|priraden|nespustil/i);
  await takeInEverySize(context, '11 retry refused');
};

export const putRunsAside = async (context: FarmContext): Promise<void> => {
  const { agents, check } = context;
  stockWaiting(agents);
  await check.attempt('11 a waiting run is postponed and a failed one hidden', () =>
    assertNoWrites(context, () => putAside(context)),
  );
  await check.attempt('11 a postponed run can be shown and restored', () =>
    assertNoWrites(context, () => restore(context)),
  );
  await check.attempt('11 the notice takes a postponed run back at once', () =>
    assertNoWrites(context, () => undoAtOnce(context)),
  );
  await check.attempt('11 a postponed run comes back when it changes', () =>
    assertNoWrites(context, () => comeBackChanged(context)),
  );
  await check.attempt('11 a failed run is tried again by one request', () => retry(context));
  await check.attempt('11 a refused retry is explained', () => refuseRetry(context));
};
