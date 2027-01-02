import assert from 'node:assert/strict';
import { assertNoWrites } from '../agent-work/expect-writes';
import { COMPANY, PROFILE, READY_AGENT } from '../agent-work/work-world';
import { nextList } from '../app/places';
import { SOURCES } from '../app/names';
import { takeInEverySize } from '../capture/small-window-shots';
import type { FarmContext } from './farm-context';
import { askFirst } from './farm-first';
import { ASKED, ENDED, FAILED, FIRST, IN_ORDER, WAITING } from './farm-texts';
import {
  agentGroup,
  assertRowSays,
  assertTitles,
  FARM,
  reread,
  rowIn,
  rowsIn,
  showAgentsList,
  showNext,
} from './farm-view';
import { stockWaiting } from './farm-waiting';
import type { Locator } from 'playwright';

const NEEDS: readonly (readonly [title: string, says: string])[] = [
  [WAITING.prices, 'Kontrola výsledku'],
  [WAITING.colors, `Otázka: ${ASKED.color}`],
  [WAITING.news, ASKED.publish],
  [WAITING.colors, READY_AGENT.name],
  [WAITING.colors, COMPANY],
  [WAITING.cleaning, PROFILE.label],
  [WAITING.version, SOURCES.t3],
];

const clockOf = (iso: string): string =>
  new Date(iso).toLocaleTimeString('sk', { hour: 'numeric', minute: '2-digit' });

const assertNeeds = async (area: Locator): Promise<void> => {
  for (const [title, says] of NEEDS) {
    await assertRowSays(rowIn(area, title), says);
  }
  await assertRowSays(rowIn(area, WAITING.cleaning), /Povolenie|Odpoveď|odpoveď/);
  await assertRowSays(rowIn(area, FAILED.timedOut), /Zlyhalo: vypršal čas/i);
};

const assertOneLine = async (area: Locator): Promise<void> => {
  const heights = await rowsIn(area).evaluateAll((rows) => rows.map((row) => row.clientHeight));
  const [lowest, highest] = [Math.min(...heights), Math.max(...heights)];
  assert.ok(highest - lowest <= 1, `the rows are ${String(lowest)} - ${String(highest)} px high`);
  const title = rowIn(area, WAITING.colors).locator(`[title*="${ASKED.color}"]`);
  assert.ok((await title.count()) > 0, 'the whole text is in the title');
};

const assertFirst = async (area: Locator, expiresAt: string): Promise<void> => {
  await assertTitles(area, [FIRST.expiring, FIRST.urgent, ...IN_ORDER]);
  await assertRowSays(rowIn(area, FIRST.expiring), `do ${clockOf(expiresAt)}`);
  const withoutTerm = await rowIn(area, WAITING.prices).innerText();
  assert.ok(!/\bdo \d{1,2}:\d{2}/.test(withoutTerm), 'no term without one from the server');
};

const keepSelected = async ({ agents, page }: FarmContext): Promise<void> => {
  const list = nextList(page);
  await rowIn(list, WAITING.manual).click();
  const selected = list.getByRole('option', { selected: true });
  await selected.filter({ hasText: WAITING.manual }).waitFor();
  agents.paperclip.cards = [];
  const prices = agents.paperclip.issues.find(({ title }) => title === WAITING.prices);
  assert.ok(prices !== undefined);
  prices.updatedAt = new Date().toISOString();
  await reread(page);
  await rowIn(list, FIRST.urgent).waitFor({ state: 'detached' });
  await selected.filter({ hasText: WAITING.manual }).waitFor();
};

export const readRows = async (context: FarmContext): Promise<void> => {
  const { agents, check, page } = context;
  stockWaiting(agents);
  const expiresAt = askFirst(agents);
  await check.attempt('1 Na rade says what each run needs', () =>
    assertNoWrites(context, async () => {
      await showNext(page);
      await assertNeeds(nextList(page));
      await assertOneLine(nextList(page));
      await takeInEverySize(context, '1 next rows');
    }),
  );
  await check.attempt('1 Na rade puts the expiring, the urgent and the oldest first', async () => {
    await assertFirst(nextList(page), expiresAt);
    await assertTitles(nextList(page), [
      WAITING.testing,
      ENDED.hermesFailed,
      FAILED.timedOut,
      FAILED.reassigned,
    ]);
  });
  await check.attempt('1 the agents list says the same in the same order', () =>
    assertNoWrites(context, async () => {
      await showAgentsList(page);
      const waiting = agentGroup(page, FARM.groups.waiting);
      await assertFirst(waiting, expiresAt);
      await assertRowSays(rowIn(waiting, WAITING.colors), `Otázka: ${ASKED.color}`);
      await takeInEverySize(context, '1 agents rows');
    }),
  );
  await check.attempt('1 the selected row stays selected while the list changes', async () => {
    await showNext(page);
    await keepSelected(context);
  });
};
