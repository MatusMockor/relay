import assert from 'node:assert/strict';
import { startOnSources } from '../app/app-generation';
import { SOURCES } from '../app/names';
import { openAllAgents } from '../app/places';
import { closeSettings, openSettings } from '../app/settings';
import { signInLauncher } from '../app/source-forms';
import { setUpHermes, setUpPaperclip, setUpT3, signInHermes, signInT3 } from '../app/source-forms';
import { followSystemTheme } from '../app/system-theme';
import { writesOf } from './expect-writes';
import type { WorkContext } from './work-context';
import { TALKS, TASKS } from './work-texts';
import { runRow } from './work-view';

const FIRST_READ_MS = 40_000;

export const connectAgents = async (context: WorkContext): Promise<void> => {
  const { agents, check, guard, page } = context;
  await startOnSources(page);
  await followSystemTheme(context);
  await check.attempt(
    `${SOURCES.t3}, ${SOURCES.hermes} and ${SOURCES.paperclip} are connected`,
    async () => {
      const t3 = await openSettings(page, 't3');
      await setUpT3(t3, agents);
      await signInT3(t3, agents);
      await signInLauncher(t3, agents);
      await setUpHermes(await openSettings(page, 'hermes'), agents);
      await signInHermes(await openSettings(page, 'hermes'), guard);
      await setUpPaperclip(await openSettings(page, 'paperclip'), agents);
      await closeSettings(page);
    },
  );
  await check.attempt('the list reads the work and writes nothing', async () => {
    await openAllAgents(page);
    for (const title of [TASKS.review, TALKS.live]) {
      await runRow(page, title).waitFor({ timeout: FIRST_READ_MS });
    }
    assert.deepEqual(writesOf(context), { paperclip: 0, hermes: 0, t3: 0 });
  });
};
