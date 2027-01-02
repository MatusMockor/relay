import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { waitingBar, WORK, workButton } from '../agent-work/work-view';
import { nextList } from '../app/places';
import { takeInEverySize } from '../capture/small-window-shots';
import { eventually } from '../greenmail/eventually';
import { talkCalled } from './farm-acts';
import type { FarmContext } from './farm-context';
import { ASKED, IN_ORDER, TYPED, WAITING } from './farm-texts';
import { agentGroup, button, FARM, showAgentsList, showNext } from './farm-view';
import { stockWaiting } from './farm-waiting';
import {
  assertCalmFocus,
  ClickCount,
  seriesPlace,
  seriesSummary,
  skip,
  waitUntilOpened,
} from './series-view';

type Solve = (context: FarmContext, clicks: ClickCount) => Promise<void>;

const MOST_CLICKS = 15;
const WRITES = { paperclip: 6, hermes: 2, t3: 0 } as const;

const press =
  (name: string): Solve =>
  ({ page }, clicks) =>
    clicks.on(workButton(page, name));

const answer =
  (choice: string): Solve =>
  async ({ page }, clicks) => {
    await clicks.on(waitingBar(page).getByText(choice, { exact: true }));
    await clicks.on(workButton(page, WORK.answer));
  };

const rejectWithReason: Solve = async ({ page }, clicks) => {
  await clicks.on(workButton(page, FARM.reject));
  await page.keyboard.type(TYPED.rejected);
  await page.keyboard.press('Enter');
};

const pass: Solve = ({ page }, clicks) => clicks.on(skip(page));

const SOLVES: Readonly<Record<string, Solve>> = {
  [WAITING.prices]: press(WORK.approve),
  [WAITING.letter]: press(WORK.approve),
  [WAITING.colors]: answer(ASKED.blue),
  [WAITING.news]: press(FARM.accept),
  [WAITING.manual]: press(WORK.approve),
  [WAITING.archive]: rejectWithReason,
  [WAITING.cleaning]: press(WORK.allow),
  [WAITING.backup]: answer(ASKED.daily),
  [WAITING.version]: pass,
  [WAITING.testing]: pass,
};

const startButton = (area: Locator): Locator =>
  area.getByRole('button', { name: FARM.startSeries });

const solveAll = async (context: FarmContext, clicks: ClickCount): Promise<void> => {
  const { page } = context;
  for (const [index, title] of IN_ORDER.entries()) {
    await waitUntilOpened(page, title, IN_ORDER);
    await seriesPlace(page, index + 1, IN_ORDER.length).waitFor();
    await assertCalmFocus(page);
    if (title === WAITING.prices) {
      await takeInEverySize(context, '4 series first');
    }
    if (title === WAITING.version) {
      await button(page.getByRole('main'), /^Otvoriť/)
        .first()
        .waitFor();
      await takeInEverySize(context, '4 series t3 code');
    }
    await SOLVES[title]?.(context, clicks);
  }
};

const assertSolved = ({ agents, ledger }: FarmContext, before: typeof ledger.counts): void => {
  const now = ledger.counts;
  assert.deepEqual(
    {
      paperclip: now.paperclip - before.paperclip,
      hermes: now.hermes - before.hermes,
      t3: now.t3 - before.t3,
    },
    WRITES,
    'one click sends one request',
  );
  ledger.accept();
  const open = agents.paperclip.issues.filter(
    ({ title, status, interactions }) =>
      IN_ORDER.includes(title) &&
      (status === 'in_review' || interactions.some((item) => item.status === 'pending')),
  );
  assert.deepEqual(
    open.map(({ title }) => title),
    [],
  );
  assert.deepEqual(talkCalled(agents, WAITING.cleaning).answers, [{ answer: 'once' }]);
  assert.deepEqual(talkCalled(agents, WAITING.backup).answers, [{ answer: ASKED.daily }]);
};

const solveTen = async (context: FarmContext): Promise<void> => {
  const { ledger, page } = context;
  ledger.assertNothingNew();
  const before = ledger.counts;
  const clicks = new ClickCount();
  await showNext(page);
  await startButton(page.getByRole('main')).filter({ hasText: '10' }).waitFor();
  await clicks.on(startButton(page.getByRole('main')));
  await solveAll(context, clicks);
  await seriesSummary(page, 8, 2).waitFor();
  await takeInEverySize(context, '4 series summary');
  context.step(`ten decisions took ${String(clicks.total)} clicks`);
  assert.ok(clicks.total <= MOST_CLICKS, `${String(clicks.total)} clicks`);
  await eventually(
    () => Promise.resolve(ledger.counts.hermes - before.hermes),
    (count) => count >= WRITES.hermes,
  );
  assertSolved(context, before);
};

const offerBoth = async ({ page }: FarmContext): Promise<void> => {
  await showNext(page);
  await startButton(page.getByRole('main')).filter({ hasText: '10' }).waitFor();
  await nextList(page).waitFor();
  await showAgentsList(page);
  await startButton(agentGroup(page, FARM.groups.waiting))
    .or(startButton(page.getByRole('main')))
    .first()
    .waitFor();
};

export const solveSeries = async (context: FarmContext): Promise<void> => {
  const { agents, check } = context;
  stockWaiting(agents);
  await check.attempt('4 both lists offer the series with its count', () => offerBoth(context));
  await check.attempt('4 ten waiting runs over three sources are solved in one series', () =>
    solveTen(context),
  );
  stockWaiting(agents);
};
