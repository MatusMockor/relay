import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { chatMessage, conversationPane, waitForMessage } from '../app/messenger';
import { openSidebarFolder } from '../app/sidebar';
import { takeThemed } from '../capture/themed-shots';
import { MAREK, PETRA } from '../slack/slack-people';
import { ACME_CHANNEL, ACME_PRIVATE, CHANNEL_ID, TEXTS } from '../slack/slack-seed';
import type { SourcesContext } from './sources-context';

const MENTION_TAIL = 'pozri prosím ten export.';
const DRAFT_TAIL = 'tento koncept dopíšem po reštarte.';
const DRAFT = `@Marek Kováč ${DRAFT_TAIL}`;

export const DRAFT_TEXTS = [MENTION_TAIL, DRAFT_TAIL];

const composerOf = (page: Page): Locator =>
  conversationPane(page).getByRole('textbox', { name: 'Napíš správu…' });

const mention = async (page: Page, typed: string, name: string): Promise<Locator> => {
  const field = composerOf(page);
  await field.click();
  await field.pressSequentially(typed);
  const list = page.getByRole('listbox', { name: 'Návrhy zmienok' });
  await list.getByRole('option', { name }).waitFor();
  return list;
};

export const mentionMember = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  await openSidebarFolder(page, ACME_CHANNEL);
  await check.attempt('a mention is offered and sent as a member id', async () => {
    const list = await mention(page, '@pet', 'Petra Nováková');
    await takeThemed(context, 'slack mention offer');
    const field = composerOf(page);
    await field.press('Enter');
    await list.waitFor({ state: 'detached' });
    assert.equal(await field.inputValue(), '@Petra Nováková ');
    await field.pressSequentially(MENTION_TAIL);
    await field.press('Enter');
    await waitForMessage(conversationPane(page), MENTION_TAIL);
    const sent = slack.acme.requestsTo('chat.postMessage').at(-1)?.params;
    assert.equal(sent?.channel, CHANNEL_ID);
    assert.equal(sent.text, `<@${PETRA}> ${MENTION_TAIL}`);
    const message = chatMessage(conversationPane(page), MENTION_TAIL);
    assert.equal(await message.locator('.cm-at').innerText(), '@Petra Nováková');
    await takeThemed(context, 'slack mention sent');
  });
};

export const leaveDraft = async (context: SourcesContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('a draft with a mention waits in its conversation', async () => {
    await openSidebarFolder(page, ACME_PRIVATE);
    await waitForMessage(conversationPane(page), TEXTS.leadership);
    await mention(page, '@mar', 'Marek Kováč');
    const field = composerOf(page);
    await field.press('Enter');
    await field.pressSequentially(DRAFT_TAIL);
    await openSidebarFolder(page, ACME_CHANNEL);
    await waitForMessage(conversationPane(page), TEXTS.root);
    assert.equal(await composerOf(page).inputValue(), '');
    await openSidebarFolder(page, ACME_PRIVATE);
    await waitForMessage(conversationPane(page), TEXTS.leadership);
    assert.equal(await composerOf(page).inputValue(), DRAFT);
  });
};

export const finishDraft = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  await check.attempt('the draft survives a restart and keeps its mention', async () => {
    await openSidebarFolder(page, ACME_PRIVATE);
    await waitForMessage(conversationPane(page), TEXTS.leadership);
    assert.equal(await composerOf(page).inputValue(), DRAFT);
    await takeThemed(context, 'restarted draft');
    await composerOf(page).press('Enter');
    await waitForMessage(conversationPane(page), DRAFT_TAIL);
    const sent = slack.acme.requestsTo('chat.postMessage').at(-1)?.params;
    assert.equal(sent?.text, `<@${MAREK}> ${DRAFT_TAIL}`);
    assert.equal(await composerOf(page).inputValue(), '');
  });
};
