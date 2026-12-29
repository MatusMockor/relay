import assert from 'node:assert/strict';
import { conversationPane, waitForMessage } from '../app/messenger';
import { openSidebarFolder } from '../app/sidebar';
import { takeThemed } from '../capture/themed-shots';
import { ACME_CHANNEL, CHANNEL_ID } from '../slack/slack-seed';
import type { SourcesContext } from './sources-context';

const TEXT = 'Táto správa vznikla počas výpadku.';
const QUIET_MS = 3_000;

export const surviveOutage = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  const delivered = (): number =>
    (slack.acme.messages.get(CHANNEL_ID) ?? []).filter(({ text }) => text === TEXT).length;
  await openSidebarFolder(page, ACME_CHANNEL);
  const pane = conversationPane(page);
  const field = pane.getByRole('textbox', { name: 'Napíš správu…' });
  await check.attempt('the keyboard alone reaches the composer', async () => {
    await page.locator('body').press('r');
    assert.equal(await field.evaluate((area) => area === document.activeElement), true);
  });
  await slack.goOffline();
  await check.attempt('a message written during an outage keeps its text', async () => {
    await page.keyboard.type(TEXT);
    await page.keyboard.press('Enter');
    await pane.getByText('Správa sa neodoslala').waitFor();
    assert.equal(await field.inputValue(), TEXT);
    await takeThemed(context, 'slack outage');
  });
  await slack.goOnline();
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
