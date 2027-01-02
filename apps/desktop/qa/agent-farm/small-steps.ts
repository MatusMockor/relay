import assert from 'node:assert/strict';
import { assertNoWrites, expectPaperclip } from '../agent-work/expect-writes';
import { agentField, composer, main, side, WORK, workButton } from '../agent-work/work-view';
import { SOURCES } from '../app/names';
import { openAllAgents } from '../app/places';
import { closeSettings, openSettings } from '../app/settings';
import { resizeWindow, SMALLEST } from '../app/window-size';
import { takeInEverySize } from '../capture/small-window-shots';
import { takeThemed } from '../capture/themed-shots';
import { readQaEnv } from '../config/qa-env';
import type { FarmContext } from './farm-context';
import { openRow, taskCalled } from './farm-acts';
import { ENDED, TYPED, WAITING, WORKING } from './farm-texts';
import { button, reread } from './farm-view';
import { stockWaiting } from './farm-waiting';

const ONE_LINE_PX = 60;
const REASON = /Paperclip[^.]*\./g;

const stopTwo = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await openRow(page, SOURCES.paperclip, WORKING.two);
  const stop = button(main(page), 'Zastaviť 2 behy');
  await stop.waitFor();
  await takeInEverySize(context, '15 stop two runs');
  await expectPaperclip(context, 2, () => stop.dblclick());
  const running = taskCalled(agents, WORKING.two).runs.filter(({ status }) => status === 'running');
  assert.equal(running.length, 0);
};

const markOldPanel = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await openRow(page, SOURCES.paperclip, WAITING.prices);
  agents.paperclip.status = 503;
  try {
    await reread(page);
    await side(page)
      .getByText(/Staršie údaje/)
      .first()
      .waitFor({ timeout: 30_000 });
    const approve = workButton(page, WORK.approve);
    assert.ok((await approve.count()) === 0 || (await approve.isDisabled()));
    await takeInEverySize(context, '15 offline panel');
  } finally {
    agents.paperclip.recover();
  }
};

const sayFailureOnce = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await openRow(page, SOURCES.paperclip, ENDED.finished);
  await composer(page, agentField()).fill(TYPED.unsent);
  agents.paperclip.status = 403;
  try {
    await expectPaperclip(context, 1, () => workButton(page, WORK.send).click());
    const text = await main(page).innerText();
    const reasons = text.match(REASON) ?? [];
    assert.equal(new Set(reasons).size, reasons.length, `said twice: ${reasons.join(' | ')}`);
    await takeThemed(context, '15 failed send');
  } finally {
    agents.paperclip.recover();
    context.ledger.accept();
  }
  await composer(page, agentField()).fill('');
};

const expireToday = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  const settings = await openSettings(page, 't3');
  await settings
    .getByText(/dnes o \d{1,2}:\d{2}/)
    .first()
    .waitFor();
  await settings
    .getByRole('button', { name: /Obnoviť prihlásenie|Prihlásiť znova/ })
    .first()
    .waitFor();
  await takeThemed(context, '15 sign-in expires today');
  await closeSettings(page);
};

const keepComposerLow = async (context: FarmContext): Promise<void> => {
  const { app, page } = context;
  const { QA_WINDOW_WIDTH: width, QA_WINDOW_HEIGHT: height } = readQaEnv();
  await openRow(page, SOURCES.paperclip, ENDED.finished);
  await resizeWindow(app.electron, page, SMALLEST);
  try {
    const box = await composer(page, agentField()).boundingBox();
    assert.ok((box?.height ?? 0) <= ONE_LINE_PX, `the field is ${String(box?.height)} px high`);
    await takeThemed(context, '15 low composer');
  } finally {
    await resizeWindow(app.electron, page, { width, height });
  }
};

const sayLimited = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  const { hermes } = agents;
  const before = hermes.conversations.length;
  for (let index = 0; index < 60; index += 1) {
    hermes.add({
      profile: 'work',
      title: `Krátky rozhovor ${String(index + 1)}`,
      startedAt: Date.now() / 1_000 - 7_200 - index,
      isLive: false,
    });
  }
  try {
    await openAllAgents(page);
    await reread(page);
    await main(page)
      .getByText(/Zobrazených prvých \d+/)
      .first()
      .waitFor();
    await takeInEverySize(context, '15 limited list');
  } finally {
    hermes.conversations.splice(before);
  }
};

export const fixSmallThings = async (context: FarmContext): Promise<void> => {
  const { agents, check } = context;
  stockWaiting(agents);
  await check.attempt('15 stopping names the number of runs', () => stopTwo(context));
  await check.attempt('15 an offline source marks the panel as older', () =>
    assertNoWrites(context, () => markOldPanel(context)),
  );
  await check.attempt('15 a failed send says its reason once', () => sayFailureOnce(context));
  await check.attempt('15 a sign-in that ends today says so and offers renewal', () =>
    assertNoWrites(context, () => expireToday(context)),
  );
  await check.attempt('15 an empty message field is one line high in a low window', () =>
    assertNoWrites(context, () => keepComposerLow(context)),
  );
  await check.attempt('15 a limited answer says how many runs are shown', () =>
    assertNoWrites(context, () => sayLimited(context)),
  );
};
