import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { invokeRelay } from '../app/relay-bridge';
import { eventually } from '../greenmail/eventually';
import { ACME_CHANNEL } from '../slack/slack-seed';
import { deliverThreadMention, type SlackWorld } from '../slack/slack-world';

export const OLD_REPLY = 'pozrel si už ten starý export?';

const channelIdOf = async (page: Page): Promise<string> => {
  const conversations = (await invokeRelay(page, 'local.chat.conversations.list')) as {
    readonly id: string;
    readonly name: string;
  }[];
  const channel = conversations.find(({ name }) => name === ACME_CHANNEL);
  assert.ok(channel, 'the old app knows the channel');
  return channel.id;
};

export const storeOldReply = async (page: Page, { acme }: SlackWorld): Promise<void> => {
  const conversationId = await channelIdOf(page);
  const threadTs = deliverThreadMention(acme, OLD_REPLY);
  const thread = await eventually(
    async () =>
      JSON.stringify(
        await invokeRelay(page, 'local.chat.messages.thread', { conversationId, threadTs }),
      ),
    (stored) => stored.includes(OLD_REPLY),
  );
  assert.ok(thread.includes(OLD_REPLY), 'the old app stored the reply');
};
