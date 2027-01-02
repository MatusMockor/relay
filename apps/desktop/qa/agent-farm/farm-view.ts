import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { main } from '../agent-work/work-view';
import { invokeRelay } from '../app/relay-bridge';
import { nextList, openAllAgents, openNext } from '../app/places';
import { eventually } from '../greenmail/eventually';

export const FARM = {
  groups: { waiting: 'Čaká na teba', failed: 'Zlyhalo', working: 'Pracuje', done: 'Hotové' },
  startSeries: /^Vybaviť čakajúce/,
  skip: 'Preskočiť',
  endSeries: 'Ukončiť',
  nextWaiting: /^Ďalšia čakajúca \(\d+\)$/,
  accept: 'Prijať návrh',
  reject: 'Odmietnuť návrh',
  returning: 'Vraciaš úlohu',
  cancelReturn: 'Zrušiť vrátenie',
  checking: 'Overujem aktuálny stav…',
  backToPlace: 'Späť na miesto',
  assignment: 'Zadanie',
  myLast: 'Tvoja posledná správa',
  lastMessage: 'Posledná správa',
  outputs: 'Dokumenty a súbory',
  sinceCheck: 'Od poslednej kontroly pribudlo:',
  postpone: 'Odložiť do zajtra',
  hide: 'Skryť',
  restore: 'Vrátiť do zoznamu',
  retry: 'Skúsiť znova',
  older: 'Hľadať staršie v Hermese a Paperclipe',
  nextTask: 'Ďalšia úloha pre tohto agenta',
  newTalk: 'Nový rozhovor',
} as const;

const REREAD_MS = 30_000;

export const reread = async (page: Page): Promise<void> => {
  await invokeRelay(page, 'local.agents.refresh');
};

export const agentGroup = (page: Page, name: string): Locator =>
  main(page).getByRole('group', { name });

export const attention = (page: Page): Locator =>
  nextList(page).getByRole('group', { name: /^Agenti vyžadujú pozornosť/ });

export const rowsIn = (area: Locator): Locator => area.getByRole('option');

export const rowText = async (row: Locator): Promise<string> =>
  (await row.innerText()).replaceAll(/\s+/g, ' ');

export const rowIn = (area: Locator, title: string): Locator =>
  rowsIn(area).filter({ hasText: title }).first();

export const showAgentsList = async (page: Page): Promise<void> => {
  await openAllAgents(page);
  await reread(page);
  await rowsIn(main(page)).first().waitFor();
};

export const showNext = async (page: Page): Promise<void> => {
  await openNext(page);
  await reread(page);
  await rowsIn(main(page)).first().waitFor();
};

export const assertRowSays = async (row: Locator, expected: RegExp | string): Promise<void> => {
  await row.waitFor();
  const isSaid = (text: string): boolean =>
    typeof expected === 'string' ? text.includes(expected) : expected.test(text);
  const text = await eventually(() => rowText(row), isSaid, REREAD_MS);
  assert.ok(isSaid(text), `the row says "${text}", expected ${String(expected)}`);
};

export const assertRowHides = async (row: Locator, forbidden: RegExp): Promise<void> => {
  await row.waitFor();
  const text = await rowText(row);
  assert.ok(!forbidden.test(text), `the row says "${text}", which has ${String(forbidden)}`);
};

export const titlesInOrder = async (
  area: Locator,
  titles: readonly string[],
): Promise<readonly string[]> => {
  const texts = (await rowsIn(area).allInnerTexts()).map((text) => text.replaceAll(/\s+/g, ' '));
  return texts.flatMap((text) => titles.find((title) => text.includes(title)) ?? []);
};

export const assertTitles = async (area: Locator, expected: readonly string[]): Promise<void> => {
  const shown = await eventually(
    () => titlesInOrder(area, expected),
    (titles) => titles.join('|') === expected.join('|'),
    REREAD_MS,
  );
  assert.deepEqual(shown, expected, 'the rows are in order');
};

export const button = (area: Locator, name: string | RegExp): Locator =>
  area.getByRole('button', { name, ...(typeof name === 'string' ? { exact: true } : {}) });
