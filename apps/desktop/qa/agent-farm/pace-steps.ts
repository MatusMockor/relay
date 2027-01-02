import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { assertNoWrites } from '../agent-work/expect-writes';
import { SOURCES } from '../app/names';
import { openNext } from '../app/places';
import { setWindowShown } from '../app/window-shown';
import type { FarmContext } from './farm-context';
import { openRow, talkCalled } from './farm-acts';
import { ENDED } from './farm-texts';
import { clearWaiting, stockWaiting } from './farm-waiting';
import { measurePace, type Pace } from './pace-count';

const SETTLE_MS = 15_000;
const VISIBLE_MS = 60_000;
const OPENED_MS = 60_000;
const HIDDEN_MS = 130_000;

const MOST = {
  openedTask: 60,
  hiddenIdleHermes: 6,
  hiddenActiveHermes: 12,
  hiddenSignIns: 0.5,
} as const;

const measure = async (context: FarmContext, label: string, ms: number): Promise<Pace> => {
  const pace = await measurePace(context.agents, ms, (wait) => context.page.waitForTimeout(wait));
  context.step(`requests per minute, ${label}: ${JSON.stringify(pace)}`);
  return pace;
};

const measureVisible = async (context: FarmContext): Promise<void> => {
  await openNext(context.page);
  await context.page.waitForTimeout(SETTLE_MS);
  const pace = await measure(context, 'visible Na rade', VISIBLE_MS);
  assert.ok(pace.paperclip > 0 && pace.hermes > 0 && pace.t3 > 0, 'every source is read');
};

const measureOpenedTask = async (context: FarmContext): Promise<void> => {
  await openRow(context.page, SOURCES.paperclip, ENDED.finished);
  await context.page.waitForTimeout(SETTLE_MS);
  const pace = await measure(context, 'opened idle Paperclip task', OPENED_MS);
  assert.ok(pace.paperclip <= MOST.openedTask, `${String(pace.paperclip)} Paperclip requests`);
};

const whileHidden = async (
  { app, page }: FarmContext,
  work: () => Promise<void>,
): Promise<void> => {
  await openNext(page);
  await setWindowShown(app.electron, page, false);
  try {
    await page.waitForTimeout(SETTLE_MS);
    await work();
  } finally {
    await setWindowShown(app.electron, page, true);
  }
};

const assertRead = (pace: Pace, mostHermes: number): void => {
  assert.ok(pace.paperclip > 0 && pace.t3 > 0, 'Paperclip and T3 Code are read every two minutes');
  assert.ok(pace.hermes > 0, 'Hermes is read');
  assert.ok(pace.hermes <= mostHermes, `${String(pace.hermes)} Hermes calls`);
  assert.ok(pace.hermesSignIns <= MOST.hiddenSignIns, 'one connection is kept');
};

const measureHiddenIdle = (context: FarmContext): Promise<void> =>
  whileHidden(context, async () => {
    const pace = await measure(context, 'hidden, no active Hermes session', HIDDEN_MS);
    assertRead(pace, MOST.hiddenIdleHermes);
  });

const measureHiddenActive = async (context: FarmContext): Promise<void> => {
  const talk = talkCalled(context.agents, ENDED.idle);
  talk.submit(randomUUID(), 'Priprav prehľad záloh.');
  await whileHidden(context, async () => {
    const pace = await measure(context, 'hidden, one active Hermes session', HIDDEN_MS);
    assertRead(pace, MOST.hiddenActiveHermes);
  });
  talk.completes();
};

export const keepPace = async (context: FarmContext): Promise<void> => {
  const { check } = context;
  await check.attempt('9 a visible list reads every source', () =>
    assertNoWrites(context, () => measureVisible(context)),
  );
  await check.attempt('9 an opened idle task is read sparingly', () =>
    assertNoWrites(context, () => measureOpenedTask(context)),
  );
};

export const keepHiddenIdlePace = async (context: FarmContext): Promise<void> => {
  clearWaiting(context.agents);
  await context.check.attempt('9 a hidden window reads seldom over one connection', () =>
    assertNoWrites(context, () => measureHiddenIdle(context)),
  );
  stockWaiting(context.agents);
};

export const keepHiddenActivePace = async (context: FarmContext): Promise<void> => {
  clearWaiting(context.agents);
  await context.check.attempt('9 a hidden window follows an active conversation', () =>
    assertNoWrites(context, () => measureHiddenActive(context)),
  );
  stockWaiting(context.agents);
};
