import assert from 'node:assert/strict';
import { closeSettings, openSettings, setSwitch } from '../app/settings';
import { takeThemed } from '../capture/themed-shots';
import type { SourcesContext } from './sources-context';

const FEATURES = ['Slack', 'Discord', 'Spúšťanie agentov', 'Prehľad agentov'] as const;
const SIDEBAR = ['Všetky správy', 'Pripojiť Slack', 'Pridať skratku', 'Prehľad agentov'] as const;

export const switchFeatures = async (context: SourcesContext, on: boolean): Promise<void> => {
  const panel = await openSettings(context.page, 'about');
  for (const feature of FEATURES) {
    await setSwitch(panel, feature, on);
  }
};

const sidebarSources = async ({ page }: SourcesContext): Promise<string[]> => {
  const labels = await page.locator('#fold .fl').allInnerTexts();
  return SIDEBAR.filter((label) => labels.includes(label));
};

export const followSystemTheme = async ({ page }: Pick<SourcesContext, 'page'>): Promise<void> => {
  const panel = await openSettings(page, 'look');
  await panel.getByRole('radio', { name: 'Podľa systému' }).click();
  await closeSettings(page);
};

export const enableFeatures = async (context: SourcesContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('nothing new is shown while the features are off', async () => {
    assert.deepEqual(await sidebarSources(context), []);
  });
  await followSystemTheme(context);
  await takeThemed(context, 'inbox features off');
  await check.attempt('turning on all four features in the settings', async () => {
    await switchFeatures(context, true);
    await takeThemed(context, 'settings features on');
    await closeSettings(page);
    await page.locator('#fold .fl', { hasText: 'Prehľad agentov' }).waitFor();
    assert.deepEqual(await sidebarSources(context), [...SIDEBAR]);
    await takeThemed(context, 'inbox features on');
  });
};
