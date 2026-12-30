import assert from 'node:assert/strict';
import { ALL_SOURCES, SOURCES } from '../app/names';
import { assertCount, nextRow, nextTexts } from '../app/next-list';
import { openInbox, openSourcesPage, waitForStart } from '../app/places';
import { listedEntries, sidebarEntry } from '../app/sidebar';
import { connectedStatus, hideSource, showButton } from '../app/source-cards';
import { waitForThreadRow } from '../app/inbox';
import { ACME } from '../slack/slack-seed';
import { assertLive } from '../sources/slack-connect-steps';
import type { HubContext } from './hub-context';
import { takeEverywhere } from './hub-shots';
import { DIRECT, MENTION, READ_MAIL, RUNS } from './hub-world';
import { NEW_MENTIONS, openSelected } from './first-selection-steps';
import { AFTER_READING } from './next-steps';

const HIDDEN = SOURCES.discord;
const CONNECTED = ALL_SOURCES.filter((source) => source !== HIDDEN);

export const leaveOneHidden = async ({ check, page }: HubContext): Promise<void> => {
  await check.attempt('an unused source is hidden for good', async () => {
    await openSourcesPage(page);
    await hideSource(page, HIDDEN);
    assert.deepEqual(await listedEntries(page, ALL_SOURCES), CONNECTED);
  });
};

export const afterRestart = async (context: HubContext): Promise<void> => {
  const { check, page, slack } = context;
  await check.attempt('the restarted app opens on Na rade with what still waits', async () => {
    await waitForStart(page);
    for (const text of [DIRECT, RUNS.waiting, RUNS.approval, RUNS.failed]) {
      await nextRow(page, text).waitFor({ timeout: 30_000 });
    }
    await assertCount(page, AFTER_READING + NEW_MENTIONS);
    const text = await nextTexts(page);
    assert.deepEqual(
      [MENTION, RUNS.finished].filter((item) => text.includes(item)),
      [],
      'what was read or opened stays away',
    );
    await context.screenshot('restarted next');
  });
  await openSelected(context);
  await check.attempt('sources, connections and mail survive the restart', async () => {
    await sidebarEntry(page, ACME).waitFor();
    await assertLive(slack.acme);
    assert.deepEqual(await listedEntries(page, ALL_SOURCES), CONNECTED);
    await openSourcesPage(page);
    for (const source of CONNECTED) {
      await connectedStatus(page, source).waitFor();
    }
    await showButton(page, HIDDEN).or(page.getByText('Zobraziť skryté zdroje')).first().waitFor();
    await takeEverywhere(context, 'sources connected');
    await openInbox(page);
    await waitForThreadRow(page, READ_MAIL);
    await takeEverywhere(context, 'mail');
  });
};
