import { assertNoWrites } from '../agent-work/expect-writes';
import { takeInEverySize } from '../capture/small-window-shots';
import type { FarmContext } from './farm-context';
import { WORKING } from './farm-texts';
import {
  agentGroup,
  assertRowHides,
  assertRowSays,
  assertTitles,
  FARM,
  rowIn,
  showAgentsList,
} from './farm-view';
import assert from 'node:assert/strict';
import { main } from '../agent-work/work-view';

const QUIET = /Ticho/;
const ATTEMPT = /Pokus/;

export const readSilence = async (context: FarmContext): Promise<void> => {
  const { check, page } = context;
  const working = agentGroup(page, FARM.groups.working);
  await check.attempt('2 silence and repeated attempts are visible', () =>
    assertNoWrites(context, async () => {
      await showAgentsList(page);
      await assertRowSays(rowIn(working, WORKING.critical), /Ticho (1[89]|2\d|3\d) min/);
      await assertRowSays(rowIn(working, WORKING.critical), 'Pokus 3');
      await assertRowSays(rowIn(working, WORKING.suspicious), /Ticho ([89]|1\d|2\d) min/);
      await takeInEverySize(context, '2 silent runs');
    }),
  );
  await check.attempt('2 the critical silence is the first working run', () =>
    assertTitles(working, [WORKING.critical, WORKING.suspicious]),
  );
  await check.attempt('2 a snoozed and a healthy run say only how long they work', async () => {
    for (const title of [WORKING.snoozed, WORKING.healthy]) {
      await assertRowHides(rowIn(working, title), QUIET);
      await assertRowHides(rowIn(working, title), ATTEMPT);
      await assertRowSays(rowIn(working, title), /\d+ min/);
    }
  });
  await check.attempt('2 nothing is called stuck', async () => {
    assert.ok(!/zaseknut/i.test((await main(page).innerText()).replaceAll('Zaseknutý import', '')));
  });
};
