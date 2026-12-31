import assert from 'node:assert/strict';
import { ALL_SOURCES } from '../app/names';
import { openSourcesPage } from '../app/places';
import { listedEntries } from '../app/sidebar';
import { hideSource } from '../app/source-cards';
import { followSystemTheme } from '../app/system-theme';
import { takeThemed } from '../capture/themed-shots';
import type { SourcesContext } from './sources-context';

export const offerEverySource = async (context: SourcesContext): Promise<void> => {
  const { check, page } = context;
  await followSystemTheme(context);
  await check.attempt('every source is offered without a switch', async () => {
    assert.deepEqual(await listedEntries(page, ALL_SOURCES), ALL_SOURCES);
    await takeThemed(context, 'nothing but mail connected');
  });
};

export const hideEverySource = async ({ page }: SourcesContext): Promise<void> => {
  await openSourcesPage(page);
  for (const source of ALL_SOURCES) {
    await hideSource(page, source);
  }
};
