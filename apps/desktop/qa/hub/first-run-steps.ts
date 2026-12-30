import assert from 'node:assert/strict';
import { startOnSources } from '../app/app-generation';
import { ALL_SOURCES } from '../app/names';
import { listedEntries } from '../app/sidebar';
import { connectButton } from '../app/source-cards';
import { followSystemTheme } from '../app/system-theme';
import type { HubContext } from './hub-context';
import { takeEverywhere } from './hub-shots';
import { assertSilent } from './traffic';

const SETTLE_MS = 3_000;

export const startEmpty = async (context: HubContext): Promise<void> => {
  const { check, guard, page } = context;
  await startOnSources(page);
  await followSystemTheme(context);
  await check.attempt('an empty profile opens on the sources page', async () => {
    assert.deepEqual(await listedEntries(page, ALL_SOURCES), ALL_SOURCES);
    for (const source of ALL_SOURCES) {
      await connectButton(page, source).waitFor();
    }
    await takeEverywhere(context, 'first run');
  });
  await check.attempt('nothing is contacted before a source is connected', async () => {
    await page.waitForTimeout(SETTLE_MS);
    await assertSilent(context, ['slack', 't3', 'hermes', 'paperclip', 'launcher', 'discord']);
    assert.deepEqual(await guard.blocked(), []);
  });
};
