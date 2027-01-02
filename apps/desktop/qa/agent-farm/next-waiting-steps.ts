import assert from 'node:assert/strict';
import { assertNoWrites } from '../agent-work/expect-writes';
import { main, waitingBar } from '../agent-work/work-view';
import { SOURCES } from '../app/names';
import { takeInEverySize } from '../capture/small-window-shots';
import type { FarmContext } from './farm-context';
import { openRow } from './farm-acts';
import { IN_ORDER, WAITING } from './farm-texts';
import { FARM } from './farm-view';
import { stockWaiting } from './farm-waiting';
import { waitUntilOpened } from './series-view';

const moveOn = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  const next = main(page).getByRole('button', { name: FARM.nextWaiting });
  await openRow(page, SOURCES.paperclip, WAITING.archive);
  await next.waitFor();
  assert.match(await next.innerText(), /\((9|10)\)/);
  await takeInEverySize(context, '4 next waiting');
  await next.click();
  await waitUntilOpened(page, WAITING.cleaning, IN_ORDER);
  await waitingBar(page).waitFor();
};

export const offerNextWaiting = async (context: FarmContext): Promise<void> => {
  stockWaiting(context.agents);
  await context.check.attempt('4 an opened run offers the next one of any source', () =>
    assertNoWrites(context, () => moveOn(context)),
  );
};
