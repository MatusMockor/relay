import type { Locator, Page } from 'playwright';
import { RIGHT_PANEL, type SourceName } from '../app/names';
import { openSidebarFolder } from '../app/sidebar';
import { READY_AGENT } from './work-world';

export const WORK = {
  waiting: 'Čaká na teba',
  send: 'Odoslať',
  attach: 'Priložiť súbor',
  stop: 'Zastaviť',
  details: 'Podrobnosti',
  check: 'Skontrolovať',
  again: 'Poslať znova',
  unsure: 'Neisté odoslanie.',
  approve: 'Schváliť',
  giveBack: 'Vrátiť na dopracovanie',
  giveBackSend: 'Vrátiť',
  giveBackCancel: 'Zrušiť vrátenie',
  giveBackField: 'Čo treba dopracovať?',
  answer: 'Odpovedať',
  accept: 'Prijať návrh',
  reject: 'Odmietnuť návrh',
  seen: 'Rozumiem',
  anew: 'Napísať ako novú',
  allow: 'Povoliť raz',
  deny: 'Zamietnuť',
  resume: 'Spustiť',
  paused: 'Kým je agent pozastavený, na správu nezareaguje.',
  solveThere: 'Toto vyrieš v Paperclipe.',
  hermesField: 'Napísať Hermesovi',
  newTalk: 'Nový rozhovor',
} as const;

export const agentField = (name: string = READY_AGENT.name): string => `Napísať agentovi ${name}`;

export const main = (page: Page): Locator => page.getByRole('main');

export const side = (page: Page): Locator => page.getByRole('complementary', { name: RIGHT_PANEL });

export const runRow = (page: Page, title: string): Locator =>
  main(page).getByRole('option').filter({ hasText: title }).first();

export const selectedRow = (page: Page, title: string): Locator =>
  main(page).getByRole('option', { selected: true }).filter({ hasText: title });

export const openedTitle = (page: Page, title: string): Locator =>
  main(page).getByRole('heading', { name: title }).first();

export const composer = (page: Page, label: string): Locator =>
  main(page).getByRole('textbox', { name: label, exact: true });

export const fileInput = (area: Locator): Locator => area.locator('input[type="file"]');

export const workButton = (page: Page, name: string): Locator =>
  main(page).getByRole('button', { name, exact: true });

export const waitingBar = (page: Page): Locator =>
  main(page).getByRole('region', { name: WORK.waiting, exact: true });

export const refusedDecision = (page: Page): Locator =>
  main(page).getByRole('region', { name: 'Neodoslané rozhodnutie', exact: true });

export const openRunsOf = (page: Page, source: SourceName): Promise<void> =>
  openSidebarFolder(page, source);

export const openWork = async (
  page: Page,
  source: SourceName,
  listed: string,
  title = listed,
): Promise<void> => {
  await openRunsOf(page, source);
  await runRow(page, listed).dblclick();
  await openedTitle(page, title).waitFor();
};

const notice = (page: Page, text: string): Locator =>
  main(page).getByRole('status').filter({ hasText: text });

export const lostTalk = (page: Page): Locator => notice(page, 'Rozhovor sa nedá načítať.');

export const lostTask = (page: Page): Locator => notice(page, 'Úloha sa nedá načítať.');

export const signInNotice = (page: Page): Locator => notice(page, 'Hermes čaká na prihlásenie.');

export const choose = async (page: Page, choice: string): Promise<void> => {
  const radio = waitingBar(page).getByRole('radio', { name: choice, exact: true });
  await radio.check();
  await workButton(page, WORK.answer).dblclick();
};

const SETTLED_MS = 60_000;

export const settleUnsure = async (page: Page): Promise<void> => {
  const unsure = main(page).getByText(WORK.unsure);
  const check = main(page).getByRole('button', { name: WORK.check, exact: true, disabled: false });
  if (await check.isVisible()) {
    await check.click({ timeout: 2_000 }).catch(() => undefined);
  }
  await unsure.waitFor({ state: 'detached', timeout: SETTLED_MS });
};
