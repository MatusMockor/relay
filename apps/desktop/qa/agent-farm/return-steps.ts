import assert from 'node:assert/strict';
import { assertNoWrites } from '../agent-work/expect-writes';
import { main, openedTitle, openRunsOf, WORK, workButton } from '../agent-work/work-view';
import { SOURCES } from '../app/names';
import { openSourcesPage } from '../app/places';
import { hideSource, showSource } from '../app/source-cards';
import { takeThemed } from '../capture/themed-shots';
import type { FarmContext } from './farm-context';
import { openRow } from './farm-acts';
import { CONTENTS, WAITING } from './farm-texts';
import { FARM, rowIn } from './farm-view';
import { stockWaiting } from './farm-waiting';

const SLOW_MS = 4_000;
const AT_ONCE_MS = 1_000;
const MINUTES_AGO = 'Priebežná poznámka číslo 30.';

const openSlowly = async (context: FarmContext, title: string): Promise<void> => {
  const { page } = context;
  await openRunsOf(page, SOURCES.paperclip);
  await rowIn(main(page), title).dblclick();
  await openedTitle(page, title).waitFor();
};

const comeBackFast = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await openRow(page, SOURCES.paperclip, WAITING.prices);
  await main(page).getByText(CONTENTS.lastWords).first().waitFor();
  await openRow(page, SOURCES.paperclip, WAITING.letter);
  agents.paperclip.readDelayMs = SLOW_MS;
  try {
    await openSlowly(context, WAITING.prices);
    await main(page)
      .getByText(CONTENTS.lastWords)
      .or(main(page).getByText(MINUTES_AGO))
      .first()
      .waitFor({ timeout: AT_ONCE_MS });
    await main(page).getByText(FARM.checking).first().waitFor({ timeout: AT_ONCE_MS });
    const approve = workButton(page, WORK.approve);
    assert.ok(
      (await approve.count()) === 0 || (await approve.isDisabled()),
      'an old view has no active decision',
    );
    await takeThemed(context, '7 remembered run');
  } finally {
    agents.paperclip.recover();
  }
  await main(page).getByText(FARM.checking).first().waitFor({ state: 'detached' });
  await approveIsReady(context);
};

const approveIsReady = ({ page }: FarmContext): Promise<void> =>
  main(page).getByRole('button', { name: WORK.approve, exact: true, disabled: false }).waitFor();

const forgetHidden = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await openSourcesPage(page);
  await hideSource(page, SOURCES.paperclip);
  await showSource(page, SOURCES.paperclip);
  agents.paperclip.readDelayMs = SLOW_MS;
  try {
    await openRunsOf(page, SOURCES.paperclip);
    await rowIn(main(page), WAITING.prices).dblclick({ timeout: SLOW_MS * 5 });
    await page.waitForTimeout(AT_ONCE_MS);
    assert.equal(await main(page).getByText(CONTENTS.lastWords).count(), 0);
  } finally {
    agents.paperclip.recover();
  }
};

export const returnFast = async (context: FarmContext): Promise<void> => {
  const { agents, check } = context;
  stockWaiting(agents);
  await check.attempt('7 a run opened before is back at once and read only', () =>
    assertNoWrites(context, () => comeBackFast(context)),
  );
  await check.attempt('7 a hidden source forgets its opened runs', () =>
    assertNoWrites(context, () => forgetHidden(context)),
  );
};
