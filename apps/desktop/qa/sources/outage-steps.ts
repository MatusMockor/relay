import assert from 'node:assert/strict';
import { conversationPane, waitForMessage } from '../app/messenger';
import { openConversation } from '../app/places';
import { sidebar } from '../app/sidebar';
import { takeInEverySize } from '../capture/small-window-shots';
import { takeThemed } from '../capture/themed-shots';
import { ACME, ACME_CHANNEL, CHANNEL_ID } from '../slack/slack-seed';
import type { SourcesContext } from './sources-context';

const TEXT = 'Táto správa vznikla počas výpadku.';
const QUIET_MS = 3_000;
const OUTAGE = 'Slack je odpojený, skúšam sa pripojiť.';
const NOTICED_MS = 10_000;
const RESTORED_MS = 30_000;

export const surviveOutage = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  const delivered = (): number =>
    (slack.acme.messages.get(CHANNEL_ID) ?? []).filter(({ text }) => text === TEXT).length;
  await openConversation(page, ACME_CHANNEL);
  const pane = conversationPane(page);
  const field = pane.getByRole('textbox', { name: 'Napísať do' });
  await check.attempt('the keyboard alone reaches the composer', async () => {
    await page.locator('body').press('r');
    assert.equal(await field.evaluate((area) => area === document.activeElement), true);
  });
  const status = pane.getByText(OUTAGE);
  const warning = sidebar(page).getByTitle(`${ACME} - ${OUTAGE}`);
  assert.equal(await status.count(), 0);
  await slack.goOffline();
  await check.attempt('the conversation and its workspace say that Slack is away', async () => {
    await status.waitFor({ timeout: NOTICED_MS });
    await warning.first().waitFor({ timeout: NOTICED_MS });
    await takeInEverySize(context, 'slack away');
  });
  await check.attempt('a message written during an outage keeps its text', async () => {
    await page.keyboard.type(TEXT);
    await page.keyboard.press('Enter');
    await pane.getByText('Správa sa neodoslala').waitFor();
    assert.equal(await field.inputValue(), TEXT);
    await takeThemed(context, 'slack outage');
  });
  await slack.goOnline();
  await check.attempt('the outage text leaves once Slack is back', async () => {
    await status.waitFor({ state: 'detached', timeout: RESTORED_MS });
    await warning.first().waitFor({ state: 'detached', timeout: RESTORED_MS });
  });
  await check.attempt('nothing is sent by itself once Slack is back', async () => {
    await page.waitForTimeout(QUIET_MS);
    assert.equal(delivered(), 0);
  });
  await check.attempt('one click after the outage sends the message once', async () => {
    await pane.getByRole('button', { name: 'Odoslať správu' }).click();
    await waitForMessage(pane, TEXT);
    assert.equal(delivered(), 1);
    assert.equal(await field.inputValue(), '');
  });
};
