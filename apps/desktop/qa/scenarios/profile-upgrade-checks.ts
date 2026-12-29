import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { runAction } from '../app/actions';
import { waitForInbox, waitForThreadRow } from '../app/inbox';
import { closeSettings, openSettings } from '../app/settings';
import type { AppSession } from './app-session';
import { DRAFT, readProfile, RULE_NAME, type ProfileContent } from './profile-content';
import { lostValues } from './profile-diff';
import type { StepRecorder } from './scenario-steps';

const FEATURES = ['Slack', 'Discord', 'Spúšťanie agentov', 'Prehľad agentov'] as const;
const NEW_FOLDERS = /Všetky správy|Slack|Discord|skratku|gent/;
const NEW_COMMANDS = ['Slack', 'Discord', 'Všetky správy', 'Prehľad agentov', 'Spustiť agenta'];

const paletteLabels = async (page: Page, query: string): Promise<string[]> => {
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Príkazy' });
  await palette.locator('input').fill(query);
  const labels = await palette.getByRole('option').allInnerTexts();
  await page.keyboard.press('Escape');
  await palette.waitFor({ state: 'detached' });
  return labels;
};

export const checkProfile = async (
  session: AppSession,
  check: StepRecorder,
  before: ProfileContent,
  run: string,
): Promise<void> => {
  const { page, screenshot } = session;
  await check.attempt(`${run}: account, settings, rules and drafts are unchanged`, async () => {
    assert.deepEqual(lostValues(before, await readProfile(page)), []);
  });
  await check.attempt(`${run}: mail is listed`, async () => {
    await waitForInbox(page, 12);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'paper');
    await screenshot(`${run} inbox`);
  });
  await check.attempt(`${run}: the sidebar shows nothing new`, async () => {
    const labels = await page.locator('#fold .fl').allInnerTexts();
    assert.doesNotMatch(labels.join('|'), NEW_FOLDERS);
  });
  await check.attempt(`${run}: the palette offers nothing new`, async () => {
    for (const command of NEW_COMMANDS) {
      const labels = await paletteLabels(page, command);
      assert.equal(labels.filter((label) => label.startsWith(command)).length, 0, command);
    }
  });
  await check.attempt(`${run}: the draft opens`, async () => {
    await runAction(page, { kind: 'goto', view: 'drafts' });
    await waitForThreadRow(page, DRAFT.subject);
    await screenshot(`${run} drafts`);
    await runAction(page, { kind: 'goto', view: 'inbox' });
  });
  await check.attempt(`${run}: every new feature is off`, async () => {
    const panel = await openSettings(page, 'about');
    for (const name of FEATURES) {
      const state = await panel
        .getByRole('switch', { name, exact: true })
        .getAttribute('aria-checked');
      assert.equal(state, 'false', name);
    }
    await screenshot(`${run} features`);
  });
  await check.attempt(`${run}: the rule is in the settings`, async () => {
    const panel = await openSettings(page, 'automations');
    await panel.getByText(RULE_NAME).first().waitFor();
    await screenshot(`${run} rules`);
    await closeSettings(page);
  });
};
