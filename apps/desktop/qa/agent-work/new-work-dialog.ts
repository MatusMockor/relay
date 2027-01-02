import type { Locator, Page } from 'playwright';
import { AGENTS, type SourceName } from '../app/names';
import { workButton } from './work-view';
import { COMPANY } from './work-world';

export const NEW_WORK = {
  text: 'Zadanie',
  company: 'Firma',
  agent: 'Agent',
  profile: 'Profil',
  task: 'Zadať úlohu',
  talk: 'Začať rozhovor',
  thread: 'Spustiť',
  anew: 'Upraviť ako nové zadanie',
  overview: 'Pozrieť v prehľade',
  expired: 'Od odoslania prešlo viac ako 6 dní.',
  found: 'Od odoslania pribudlo:',
  unsure: 'Neisté zadanie.',
  paused: /Pustí sa do nej, až keď ho spustíš/,
} as const;

export const newWorkDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: AGENTS.newWork });

export const tile = (dialog: Locator, source: SourceName): Locator =>
  dialog.getByRole('radio', { name: source, exact: true });

export const openNewWork = async (page: Page): Promise<Locator> => {
  await workButton(page, AGENTS.newWork).click();
  const dialog = newWorkDialog(page);
  await dialog.waitFor();
  return dialog;
};

export const workText = (dialog: Locator): Locator =>
  dialog.getByRole('textbox', { name: NEW_WORK.text, exact: true });

export const startButton = (dialog: Locator, name: string): Locator =>
  dialog.getByRole('button', { name, exact: true, disabled: false });

export const pickAgent = async (dialog: Locator, name: string): Promise<void> => {
  await dialog.getByLabel(NEW_WORK.company, { exact: true }).selectOption({ label: COMPANY });
  const field = dialog.getByRole('combobox', { name: NEW_WORK.agent, exact: true });
  await field.click();
  await field.fill(name);
  await dialog.getByRole('option', { name }).click();
};
