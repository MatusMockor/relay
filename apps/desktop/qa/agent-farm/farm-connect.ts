import assert from 'node:assert/strict';
import { runRow } from '../agent-work/work-view';
import { startOnSources } from '../app/app-generation';
import { openAllAgents } from '../app/places';
import { closeSettings, openSettings } from '../app/settings';
import {
  setUpHermes,
  setUpPaperclip,
  setUpT3,
  signInHermes,
  signInLauncher,
  signInT3,
} from '../app/source-forms';
import { followSystemTheme } from '../app/system-theme';
import type { FarmContext } from './farm-context';
import { WAITING } from './farm-texts';

const FIRST_READ_MS = 40_000;

const connect = async ({ agents, guard, page }: FarmContext): Promise<void> => {
  const t3 = await openSettings(page, 't3');
  await setUpT3(t3, agents);
  await signInT3(t3, agents);
  await signInLauncher(t3, agents);
  await setUpHermes(await openSettings(page, 'hermes'), agents);
  await signInHermes(await openSettings(page, 'hermes'), guard);
  await setUpPaperclip(await openSettings(page, 'paperclip'), agents);
  await closeSettings(page);
};

export const connectFarm = async (context: FarmContext): Promise<void> => {
  const { check, ledger, page } = context;
  await startOnSources(page);
  await followSystemTheme(context);
  await check.attempt('three sources are connected', () => connect(context));
  await check.attempt('the farm is read and nothing is written', async () => {
    await openAllAgents(page);
    for (const title of [WAITING.prices, WAITING.cleaning, WAITING.version]) {
      await runRow(page, title).waitFor({ timeout: FIRST_READ_MS });
    }
    assert.deepEqual(ledger.counts, { paperclip: 0, hermes: 0, t3: 0 });
  });
};
