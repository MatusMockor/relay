import type { Locator } from 'playwright';
import { LAUNCHER } from '../app/names';

const PROJECT = 'Ukážkový projekt';

export const pickProject = async (dialog: Locator): Promise<void> => {
  const project = dialog.getByRole('combobox', { name: LAUNCHER.project, exact: true });
  const change = dialog.getByRole('button', { name: LAUNCHER.change, exact: true });
  await change.or(project).first().waitFor();
  if (await change.isVisible()) {
    await change.click();
  }
  await project.click();
  await project.fill(PROJECT);
  await dialog.getByRole('option', { name: PROJECT }).click();
};
