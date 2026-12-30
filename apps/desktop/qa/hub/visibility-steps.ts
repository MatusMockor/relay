import assert from 'node:assert/strict';
import { closeLayers } from '../app/layers';
import { SOURCES } from '../app/names';
import { assertCount, nextRow, nextTexts, waitUntilGone } from '../app/next-list';
import { openNext, openSourcesPage } from '../app/places';
import { listedEntries, sidebarEntry } from '../app/sidebar';
import { hideSource, showSource } from '../app/source-cards';
import { eventually } from '../greenmail/eventually';
import { ACME } from '../slack/slack-seed';
import { assertLive } from '../sources/slack-connect-steps';
import type { HubContext } from './hub-context';
import { takeEverywhere } from './hub-shots';
import { DIRECT, RUNS } from './hub-world';
import { AFTER_READING } from './next-steps';
import { trafficOf } from './traffic';

const QUIET_MS = 20_000;

export const hideAndShow = async (context: HubContext): Promise<void> => {
  const { check, page, slack } = context;
  await check.attempt('a hidden agent source leaves everything and is not asked', async () => {
    await openSourcesPage(page);
    await hideSource(page, SOURCES.paperclip);
    await takeEverywhere(context, 'sources with a hidden one');
    assert.deepEqual(await listedEntries(page, [SOURCES.paperclip]), []);
    await openNext(page);
    await waitUntilGone(page, RUNS.approval);
    await assertCount(page, AFTER_READING - 1);
    const before = (await trafficOf(context)).paperclip;
    await page.waitForTimeout(QUIET_MS);
    assert.equal((await trafficOf(context)).paperclip, before);
  });
  await check.attempt('hidden Slack closes its connection', async () => {
    await openSourcesPage(page);
    await hideSource(page, SOURCES.slack);
    const connections = await eventually(
      () => Promise.resolve(slack.acme.socket.connectionCount),
      (count) => count === 0,
    );
    assert.equal(connections, 0);
    await openNext(page);
    assert.equal((await nextTexts(page)).includes(DIRECT), false);
  });
  await check.attempt('shown sources come back with their connection', async () => {
    await closeLayers(page);
    await openSourcesPage(page);
    await showSource(page, SOURCES.slack);
    await showSource(page, SOURCES.paperclip);
    await sidebarEntry(page, ACME).waitFor();
    await assertLive(slack.acme);
    await openNext(page);
    await nextRow(page, DIRECT).waitFor({ timeout: 30_000 });
    await nextRow(page, RUNS.approval).waitFor({ timeout: 30_000 });
    await assertCount(page, AFTER_READING);
  });
};
