import assert from 'node:assert/strict';
import {
  addReaction,
  chatMessage,
  conversationPane,
  openMessageThread,
  sendMessage,
  threadPane,
  waitForMessage,
} from '../app/messenger';
import { openSidebarFolder } from '../app/sidebar';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import { PETRA } from '../slack/slack-people';
import {
  ACME_CHANNEL,
  ACME_PRIVATE,
  BETA_CHANNEL,
  CHANNEL_ID,
  DIRECT_ID,
  DIRECT_PARTNER,
  TEXTS,
} from '../slack/slack-seed';
import { deliverLive } from '../slack/slack-world';
import type { SourcesContext } from './sources-context';

const REPLY = 'Opravím to dnes, test už mám.';
const POSTED = 'Skúsim to overiť aj na testovacom prostredí.';
const LIVE = 'Práve prišla nová chyba z produkcie.';
const EMOJI = 'tada';

const readMarkOf = ({ slack }: SourcesContext, channel: string): Promise<string> =>
  eventually(
    () => Promise.resolve(slack.acme.readMarks.get(channel) ?? ''),
    (mark) => mark !== '',
  );

export const readConversations = async (context: SourcesContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('the channel shows its messages', async () => {
    await openSidebarFolder(page, ACME_CHANNEL);
    await waitForMessage(conversationPane(page), TEXTS.root);
    await waitForMessage(conversationPane(page), TEXTS.rich);
    assert.equal(await chatMessage(conversationPane(page), TEXTS.lastReply).count(), 0);
    await takeThemed(context, 'slack channel');
  });
  await check.attempt('opening the channel marks it as read', async () => {
    assert.notEqual(await readMarkOf(context, CHANNEL_ID), '');
  });
  await check.attempt('the direct message shows and gets read', async () => {
    const folder = page.locator('button.src-f', { hasText: DIRECT_PARTNER });
    assert.equal(await folder.locator('.n').innerText(), '2');
    await openSidebarFolder(page, DIRECT_PARTNER);
    await waitForMessage(conversationPane(page), TEXTS.direct);
    await waitForMessage(conversationPane(page), TEXTS.directLater);
    await folder.locator('.n').waitFor({ state: 'detached' });
    assert.notEqual(await readMarkOf(context, DIRECT_ID), '');
    await takeThemed(context, 'slack direct message');
  });
  await check.attempt('the private channel and the second workspace open', async () => {
    await openSidebarFolder(page, ACME_PRIVATE);
    await waitForMessage(conversationPane(page), TEXTS.leadership);
    await openSidebarFolder(page, BETA_CHANNEL);
    await waitForMessage(conversationPane(page), TEXTS.design);
    await context.screenshot('slack second workspace');
  });
};

export const checkThread = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  await openSidebarFolder(page, ACME_CHANNEL);
  await check.attempt('the thread opens with its replies', async () => {
    const pane = await openMessageThread(page, TEXTS.root);
    await waitForMessage(pane, TEXTS.firstReply);
    await waitForMessage(pane, TEXTS.lastReply);
    await takeThemed(context, 'slack thread');
  });
  await check.attempt('a reply is sent to the thread', async () => {
    await sendMessage(threadPane(page), 'Odpovedz vo vlákne…', REPLY);
    const posted = slack.acme.requestsTo('chat.postMessage').map(({ params }) => params);
    assert.equal(posted.length, 1);
    assert.equal(posted[0]?.channel, CHANNEL_ID);
    assert.equal(posted[0].text, REPLY);
    const root = slack.acme.messages.get(CHANNEL_ID)?.find(({ text }) => text === TEXTS.root);
    assert.equal(posted[0].thread_ts, root?.ts);
    await takeThemed(context, 'slack thread reply');
  });
  await check.attempt('Escape closes the thread', async () => {
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await threadPane(page).waitFor({ state: 'detached' });
    await conversationPane(page).waitFor();
  });
};

export const writeMessages = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  await openSidebarFolder(page, ACME_CHANNEL);
  await check.attempt('a message is sent to the channel', async () => {
    await sendMessage(conversationPane(page), 'Napíš správu…', POSTED);
    assert.equal(slack.acme.requestsTo('chat.postMessage').at(-1)?.params.text, POSTED);
  });
  await check.attempt('a reaction is added and removed', async () => {
    const reaction = await addReaction(page, TEXTS.rich, EMOJI);
    await reaction.waitFor();
    assert.equal(slack.acme.requestsTo('reactions.add')[0]?.params.name, EMOJI);
    await takeThemed(context, 'slack reaction');
    await reaction.click();
    await reaction.waitFor({ state: 'detached' });
    assert.equal(slack.acme.requestsTo('reactions.remove').length, 1);
  });
};

export const receiveLive = async (context: SourcesContext): Promise<void> => {
  const { check, page, slack } = context;
  await openSidebarFolder(page, ACME_CHANNEL);
  await check.attempt('a live message appears in the open channel', async () => {
    deliverLive(slack.acme, { channel: CHANNEL_ID, user: PETRA, text: LIVE });
    await waitForMessage(conversationPane(page), LIVE);
    await context.screenshot('slack live message');
    const newest = slack.acme.messages.get(CHANNEL_ID)?.at(-1)?.ts;
    const mark = await eventually(
      () => Promise.resolve(slack.acme.readMarks.get(CHANNEL_ID)),
      (ts) => ts === newest,
    );
    assert.equal(mark, newest, 'the live message is read in the open conversation');
  });
};
