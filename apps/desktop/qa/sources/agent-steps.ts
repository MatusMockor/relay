import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { AGENTS, RIGHT_PANEL, SIDEBAR, SOURCES, type SourceName } from '../app/names';
import { openAllAgents, openSourcesPage } from '../app/places';
import { closeSettings, openSettings } from '../app/settings';
import { listedEntries } from '../app/sidebar';
import { connectButton, connectOffer } from '../app/source-cards';
import {
  setUpHermes,
  setUpPaperclip,
  setUpT3,
  signInHermes,
  signInT3,
  T3_WEB,
} from '../app/source-forms';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import type { SourcesContext } from './sources-context';

const AGENT_SOURCES: readonly SourceName[] = [SOURCES.t3, SOURCES.hermes, SOURCES.paperclip];
const RUNNING = 'Oprava exportu faktúr';

const overview = (page: Page): Locator => page.getByRole('main');

const sourceState = (page: Page, source: SourceName, status: string): Locator =>
  overview(page).getByRole('status', { name: `${source}: ${status}`, exact: true });

const runRow = (page: Page, title: string): Locator =>
  overview(page).getByRole('option').filter({ hasText: title }).first();

const REFRESH_MS = 40_000;

const refresh = (page: Page): Promise<void> =>
  overview(page).getByRole('button', { name: 'Obnoviť', exact: true }).click();

const showUnconfigured = async (context: SourcesContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('agents without a connection offer it', async () => {
    await openSourcesPage(page);
    for (const source of AGENT_SOURCES) {
      await connectButton(page, source).waitFor();
    }
    await takeThemed(context, 'agents not configured');
  });
};

const showSignedOut = async (context: SourcesContext): Promise<void> => {
  const { agents, check, page } = context;
  await check.attempt('a source without a sign-in stays unconnected', async () => {
    await setUpT3(await openSettings(page, 't3'), agents);
    await setUpHermes(await openSettings(page, 'hermes'), agents);
    await takeThemed(context, 'agents settings signed out');
    await closeSettings(page);
    for (const source of [SOURCES.t3, SOURCES.hermes]) {
      await connectButton(page, source).waitFor();
      await connectOffer(page, source).waitFor();
    }
    assert.deepEqual(await listedEntries(page, [SIDEBAR.allAgents]), []);
  });
};

const connectSources = async (context: SourcesContext): Promise<void> => {
  const { agents, check, page } = context;
  await check.attempt('signing in to T3 Code and Hermes and adding Paperclip', async () => {
    await signInT3(await openSettings(page, 't3'), agents);
    await signInHermes(await openSettings(page, 'hermes'), context.guard);
    await setUpPaperclip(await openSettings(page, 'paperclip'), agents);
    await takeThemed(context, 'agents settings signed in');
    await closeSettings(page);
  });
  await check.attempt('the overview shows the runs of all three sources', async () => {
    await openAllAgents(page);
    for (const title of [RUNNING, 'Ranný prehľad správ', 'Úloha 1']) {
      await runRow(page, title).waitFor();
    }
    await takeThemed(context, 'agents connected');
  });
};

const loseSource = async (context: SourcesContext): Promise<void> => {
  const { agents, check, guard, page } = context;
  await check.attempt('a run opens its web page outside the app', async () => {
    await runRow(page, RUNNING).click();
    await page.getByRole('button', { name: AGENTS.openIn(SOURCES.t3) }).click();
    const opened = await eventually(
      () => guard.opened(),
      (urls) => urls.some((url) => url.startsWith(T3_WEB)),
    );
    assert.ok(opened.some((url) => url.startsWith(T3_WEB)));
  });
  await check.attempt('Hermes and Paperclip runs open inside Relay', async () => {
    const before = (await guard.opened()).length;
    for (const title of ['Ranný prehľad správ', 'Úloha 1']) {
      await runRow(page, title).click();
      await page
        .getByRole('complementary', { name: RIGHT_PANEL })
        .getByRole('button', { name: AGENTS.open, exact: true })
        .click();
      await overview(page).getByRole('heading', { name: title }).first().waitFor();
      await overview(page)
        .getByRole('textbox', { name: /^Napísať / })
        .waitFor();
      await takeThemed(context, `agents opened ${title}`);
      await page.keyboard.press('Escape');
      await runRow(page, title).waitFor();
    }
    assert.equal((await guard.opened()).length, before);
  });
  await check.attempt('an unreachable source does not hide the others', async () => {
    agents.paperclip.status = 500;
    await refresh(page);
    await sourceState(page, SOURCES.paperclip, 'Nedostupné').waitFor({ timeout: REFRESH_MS });
    await runRow(page, RUNNING).waitFor();
    await runRow(page, 'Úloha 1').getByText('Staršie údaje').waitFor();
    await takeThemed(context, 'agents source offline');
    agents.paperclip.status = 200;
    await refresh(page);
    await sourceState(page, SOURCES.paperclip, 'Nedostupné').waitFor({
      state: 'detached',
      timeout: REFRESH_MS,
    });
  });
};

export const checkAgentOverview = async (context: SourcesContext): Promise<void> => {
  await showUnconfigured(context);
  await showSignedOut(context);
  await connectSources(context);
  await loseSource(context);
};
