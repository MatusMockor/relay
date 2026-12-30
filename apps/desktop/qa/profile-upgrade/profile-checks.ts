import assert from 'node:assert/strict';
import { runAction } from '../app/actions';
import { waitForInbox, waitForThreadRow } from '../app/inbox';
import { ALL_SOURCES } from '../app/names';
import { nextRow, nextTexts } from '../app/next-list';
import { openInbox, openSourcesPage, waitForStart } from '../app/places';
import { closeSettings, openSettings } from '../app/settings';
import { listedEntries } from '../app/sidebar';
import { hideButton } from '../app/source-cards';
import type { GuardedSession } from '../scenarios/guarded-run';
import type { OldProfile } from './old-profiles';
import { DRAFT, readProfile, RULE_NAME, type ProfileContent } from './profile-content';
import { lostValues } from './profile-diff';

const THREADS = 12;
const SETTLE_MS = 8_000;

export const checkProfile = async (
  session: GuardedSession,
  profile: OldProfile,
  before: ProfileContent,
  start: string,
): Promise<void> => {
  const { check, page, screenshot } = session;
  const run = `${profile.name}, ${start}`;
  await check.attempt(`${run}: the app opens on Na rade`, async () => {
    await waitForStart(page);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'paper');
    await screenshot(`${run} start`);
  });
  await check.attempt(`${run}: everything stored is unchanged`, async () => {
    assert.deepEqual(lostValues(before, await readProfile(page, profile.sourceReads)), []);
  });
  await check.attempt(`${run}: only what is new waits on Na rade`, async () => {
    for (const text of profile.waiting) {
      await nextRow(page, text).waitFor({ timeout: 30_000 });
    }
    await page.waitForTimeout(SETTLE_MS);
    const shown = await nextTexts(page);
    assert.deepEqual(
      profile.settled.filter((text) => shown.includes(text)),
      [],
    );
    await screenshot(`${run} na rade`);
  });
  await check.attempt(`${run}: every source is in the sidebar`, async () => {
    assert.deepEqual(await listedEntries(page, profile.sidebar), profile.sidebar);
  });
  await check.attempt(`${run}: every source is visible`, async () => {
    await openSourcesPage(page);
    for (const source of ALL_SOURCES) {
      await hideButton(page, source).waitFor();
    }
    await screenshot(`${run} sources`);
  });
  await check.attempt(`${run}: mail is listed`, async () => {
    await openInbox(page);
    await waitForInbox(page, THREADS);
    await screenshot(`${run} inbox`);
  });
  await check.attempt(`${run}: the draft opens`, async () => {
    await runAction(page, { kind: 'goto', view: 'drafts' });
    await waitForThreadRow(page, DRAFT.subject);
    await screenshot(`${run} drafts`);
  });
  await check.attempt(`${run}: the rule is in the settings`, async () => {
    const panel = await openSettings(page, 'automations');
    await panel.getByText(RULE_NAME).first().waitFor();
    await screenshot(`${run} rules`);
    await closeSettings(page);
  });
};
