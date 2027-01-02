import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { assertNoWrites } from '../agent-work/expect-writes';
import { openedTitle } from '../agent-work/work-view';
import { COMPANY, PROFILE, READY_AGENT } from '../agent-work/work-world';
import { SOURCES } from '../app/names';
import { closeLayers } from '../app/layers';
import { openNext } from '../app/places';
import { openSearch, searchField, searchPlace } from '../app/search';
import { takeInEverySize } from '../capture/small-window-shots';
import type { FarmContext } from './farm-context';
import { openRow } from './farm-acts';
import { CONTENTS, OLDER, WAITING } from './farm-texts';
import { FARM } from './farm-view';
import { stockWaiting } from './farm-waiting';

const TYPING_MS = 1_500;

const dialog = ({ page }: FarmContext): Locator => page.getByRole('dialog', { name: /^Hľadať/ });

const option = (context: FarmContext, text: string): Locator =>
  dialog(context).getByRole('option').filter({ hasText: text }).first();

const searchCalls = ({ agents }: FarmContext): number =>
  agents.paperclip.requests.filter((path) => path.endsWith('/search')).length +
  agents.hermes.calls.filter(
    ({ method, params }) =>
      method === 'session.list' && params.query !== undefined && params.include_hidden !== true,
  ).length;

const searchAgents = async (context: FarmContext, query: string): Promise<void> => {
  const { page } = context;
  await closeLayers(page);
  await openNext(page);
  await openSearch(page, query);
  const scope = searchPlace(page, 'Agenti', false);
  if ((await scope.count()) > 0) {
    await scope.click();
    await searchPlace(page, 'Agenti', true).waitFor();
  }
};

const findLocally = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  const before = searchCalls(context);
  for (const [query, title] of [
    ['cenník', WAITING.prices],
    [`${READY_AGENT.name} farby`, WAITING.colors],
  ] as const) {
    await searchAgents(context, query);
    await option(context, title).waitFor();
  }
  await page.waitForTimeout(TYPING_MS);
  assert.equal(searchCalls(context), before, 'typing asks no service');
};

const findByCode = async (context: FarmContext): Promise<void> => {
  const before = searchCalls(context);
  await searchAgents(context, 'ACM-22');
  await option(context, WAITING.colors).waitFor();
  assert.equal(searchCalls(context), before, 'typing asks no service');
};

const findDocument = async (context: FarmContext): Promise<void> => {
  await closeLayers(context.page);
  await openRow(context.page, SOURCES.paperclip, WAITING.prices);
  await openedTitle(context.page, WAITING.prices).waitFor();
  await searchAgents(context, CONTENTS.oldReport);
  await option(context, CONTENTS.oldReport).or(option(context, WAITING.prices)).first().waitFor();
};

const findOlder = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await searchAgents(context, OLDER.query);
  const before = searchCalls(context);
  await option(context, FARM.older).click();
  const task = option(context, OLDER.task);
  const talk = option(context, OLDER.talk);
  await task.waitFor();
  await talk.waitFor();
  const [taskText, talkText] = [await task.innerText(), await talk.innerText()];
  assert.ok(taskText.includes(OLDER.code) && taskText.includes(COMPANY), taskText);
  assert.ok(talkText.includes(PROFILE.label), talkText);
  assert.ok(searchCalls(context) > before);
  await takeInEverySize(context, '12 older work');
  await task.click();
  await openedTitle(page, OLDER.task).waitFor();
};

const openOldTalk = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  const talk = agents.hermes.conversations.find(({ title }) => title === OLDER.talk);
  await searchAgents(context, 'papier');
  await option(context, FARM.older).waitFor();
  const resting = searchCalls(context);
  await searchField(page).press('ArrowUp');
  await option(context, FARM.older).click();
  await option(context, OLDER.talk).click();
  await openedTitle(page, OLDER.talk).waitFor();
  assert.ok(searchCalls(context) > resting);
  assert.equal(talk?.isLive, false, 'an old conversation is only read');
};

const sayIncomplete = async (context: FarmContext): Promise<void> => {
  await searchAgents(context, OLDER.many);
  await option(context, FARM.older).click();
  await option(context, OLDER.many).waitFor();
  const text = await dialog(context).innerText();
  assert.match(text, /nemusia byť všetky|nie sú všetky|neúpln|iba časť|len časť|prvých|spresni/i);
  await takeInEverySize(context, '12 incomplete results');
};

const keepOtherResults = async (context: FarmContext): Promise<void> => {
  const { agents } = context;
  agents.hermes.setReachable(false);
  try {
    await searchAgents(context, OLDER.query);
    await option(context, FARM.older).click();
    await option(context, OLDER.task).waitFor();
    assert.match(await dialog(context).innerText(), /Hermes/);
    await takeInEverySize(context, '12 one service is offline');
  } finally {
    agents.hermes.setReachable(true);
  }
};

export const findOlderWork = async (context: FarmContext): Promise<void> => {
  const { agents, check, page } = context;
  stockWaiting(agents);
  const steps: readonly (readonly [string, (step: FarmContext) => Promise<void>])[] = [
    ['12 local matches come at once without asking a service', findLocally],
    ['12 a run that was not opened is found by its code', findByCode],
    ['12 a document of an opened run is found by its name', findDocument],
    ['12 older work is asked for by one click and opens in Relay', findOlder],
    ['12 an old conversation opens without waking it', openOldTalk],
    ['12 incomplete results say so', sayIncomplete],
    ['12 one offline service does not hide the other one', keepOtherResults],
  ];
  for (const [label, step] of steps) {
    await check.attempt(label, () => assertNoWrites(context, () => step(context)));
  }
  await closeLayers(page);
};
