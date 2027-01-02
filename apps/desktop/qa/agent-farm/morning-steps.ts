import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { COMPANY_ID } from '@relay/agent-overview/testing';
import { assertNoWrites } from '../agent-work/expect-writes';
import { READY_AGENT } from '../agent-work/work-world';
import type { AgentWorld } from '../agents/agent-world';
import { BOARD, deskIssue, deskRun } from '../agents/paperclip/paperclip-issue';
import { nextList, openNext, waitForStart } from '../app/places';
import { takeInEverySize } from '../capture/small-window-shots';
import type { FarmContext } from './farm-context';
import { MORNING, WAITING } from './farm-texts';
import {
  button,
  FARM,
  reread,
  rowIn,
  rowsIn,
  showAgentsList,
  showNext,
  attention,
} from './farm-view';

const summary = ({ page }: FarmContext): Locator =>
  page.getByRole('main').getByText(new RegExp(`^${FARM.sinceCheck}`));

export const sayNothingFirst = async (context: FarmContext): Promise<void> => {
  await context.check.attempt('10 the first start says nothing about the night', () =>
    assertNoWrites(context, async () => {
      await showNext(context.page);
      assert.equal(await summary(context).count(), 0);
    }),
  );
};

const NIGHT_MS = 8 * 60 * 60_000;

const sleepOverNight = async ({ page }: FarmContext): Promise<void> => {
  await showAgentsList(page);
  await page.evaluate((night) => {
    const key = 'relay.next.last-check';
    const check = JSON.parse(localStorage.getItem(key) ?? '{}') as { presentAt?: string };
    const presentAt = new Date(Date.parse(check.presentAt ?? '') - night).toISOString();
    localStorage.setItem(key, JSON.stringify({ ...check, presentAt }));
  }, NIGHT_MS);
};

export const postponeForNight = async (context: FarmContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('11 a run is postponed before Relay is closed', () =>
    assertNoWrites(context, async () => {
      await showNext(page);
      await rowIn(attention(page), WAITING.manual).click();
      await button(page.getByRole('main'), FARM.postpone)
        .or(button(page.getByRole('complementary'), FARM.postpone))
        .first()
        .click();
      await rowIn(attention(page), WAITING.manual).waitFor({ state: 'detached' });
    }),
  );
  await sleepOverNight(context);
};

const task = (code: number, title: string, more: object) =>
  deskIssue({
    companyId: COMPANY_ID,
    identifier: `ACM-${String(code)}`,
    title,
    assigneeAgentId: READY_AGENT.id,
    updatedAt: new Date().toISOString(),
    ...more,
  });

export const workOvernight = ({ paperclip }: AgentWorld): void => {
  const mine = { status: 'in_review', assigneeAgentId: null, assigneeUserId: BOARD };
  const ended = (status: string) => ({ runs: [deskRun(READY_AGENT.id, status, 1)] });
  paperclip.issues.push(
    ...MORNING.waiting.map((title, index) => task(400 + index, title, mine)),
    task(410, MORNING.failed, { status: 'in_progress', ...ended('failed') }),
    ...MORNING.done.map((title, index) =>
      task(420 + index, title, { status: 'done', ...ended('succeeded') }),
    ),
  );
};

const sumUpNight = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await waitForStart(page);
  await openNext(page);
  await summary(context).waitFor({ timeout: 40_000 });
  const text = await summary(context).innerText();
  assert.match(text, /3 čakajú/);
  assert.match(text, /1 zlyhalo/);
  assert.match(text, /2 hotové/);
  await takeInEverySize(context, '10 since the last check');
};

const filterNight = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await summary(context).click();
  await rowIn(attention(page), WAITING.prices).waitFor({ state: 'detached' });
  await rowIn(attention(page), MORNING.failed).waitFor();
  const added = [...MORNING.waiting, MORNING.failed, ...MORNING.done];
  assert.equal(await rowsIn(nextList(page)).count(), added.length, 'a click shows what was added');
  await takeInEverySize(context, '10 only what was added');
  await button(page.getByRole('main'), 'Zobraziť všetko').click();
  await rowIn(attention(page), WAITING.prices).waitFor();
};

const surviveOutage = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  agents.paperclip.status = 503;
  await reread(page);
  assert.ok(!/\b0 (čakaj|zlyhal|hotov)/.test(await page.getByRole('main').innerText()));
  agents.paperclip.recover();
};

export const wakeUp = async (context: FarmContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('10 Na rade sums up what was added', () =>
    assertNoWrites(context, () => sumUpNight(context)),
  );
  await check.attempt('11 a postponed run stays postponed after a restart', async () => {
    assert.equal(await rowIn(attention(page), WAITING.manual).count(), 0);
    await page
      .getByRole('main')
      .getByText(/Odložené \(1\)/)
      .first()
      .waitFor();
  });
  await check.attempt('10 a click shows only what was added', () =>
    assertNoWrites(context, () => filterNight(context)),
  );
  await check.attempt('10 an outage shows no false zero', () =>
    assertNoWrites(context, () => surviveOutage(context)),
  );
};
