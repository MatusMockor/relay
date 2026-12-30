import type { ChatClient } from '@relay/client';
import { createLocalChatClient } from '@relay/client/local';
import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import { type ChatConversationId, chatConversationId, slackConnectionId } from '@relay/shared';
import { expect, vi } from 'vitest';
import { slackProvidersAt } from '../../main/support/stub-slack';
import { startDesktop } from './desktop-app';
import { openSlackDoor, type SlackDoor } from './slack-door';
import { DIRECT, GENERAL, GROUP, LONG, OWNER, RANDOM, seedAcme, seedSeverka } from './slack-seed';

export const ACME_ID = slackConnectionId('T0ACME', OWNER);
export const SEVERKA_ID = slackConnectionId('T0SEVERKA', OWNER);

export const places = {
  general: chatConversationId(ACME_ID, GENERAL),
  random: chatConversationId(ACME_ID, RANDOM),
  long: chatConversationId(ACME_ID, LONG),
  group: chatConversationId(ACME_ID, GROUP),
  direct: chatConversationId(SEVERKA_ID, DIRECT),
} as const;

export interface SlackDesktop {
  readonly acme: SlackStub;
  readonly severka: SlackStub;
  readonly door: SlackDoor;
  readonly client: ChatClient;
  tsOf(channel: string, text: string): string;
  lastRead(id: ChatConversationId): Promise<string | null | undefined>;
  close(): Promise<void>;
}

const connect = async (client: ChatClient, { self }: SlackStub): Promise<void> => {
  const { userToken, appToken } = self;
  const { id } = await client.connect({ provider: 'slack', userToken, appToken });
  await client.updateConnection({ id, showAll: true });
};

const newestText = async (client: ChatClient, conversationId: ChatConversationId) =>
  (await client.listMessages({ conversationId, before: null, limit: 1 })).messages.at(-1)?.text;

const waitUntilStored = (client: ChatClient, slacks: readonly SlackStub[]): Promise<void> =>
  vi.waitFor(
    async () => {
      const listed = await client.listConversations();
      expect(listed.map(({ id }) => id).sort()).toEqual([...Object.values(places)].sort());
      const newest = await Promise.all(listed.map(({ id }) => newestText(client, id)));
      expect(newest).not.toContain(undefined);
      expect(slacks.map(({ socket }) => socket.connectionCount)).toEqual([1, 1]);
    },
    { timeout: 8_000, interval: 50 },
  );

export const startSlackDesktop = async (): Promise<SlackDesktop> => {
  const [acme, severka] = await Promise.all([startSlackStub(), startSlackStub()]);
  seedAcme(acme);
  seedSeverka(severka);
  const slacks = [acme, severka];
  const door = await openSlackDoor(slacks);
  const desktop = await startDesktop({
    googleConfigured: false,
    chatProviders: slackProvidersAt(door.url, slacks),
    device: { mode: 'local', features: { chat: true } },
  });
  await desktop.harness.runtime.start();
  const client = createLocalChatClient(desktop.harness.bridge);
  await connect(client, acme);
  await connect(client, severka);
  await waitUntilStored(client, slacks);
  return {
    acme,
    severka,
    door,
    client,
    tsOf: (channel, text) => {
      const found = acme.messages.get(channel)?.find((message) => message.text === text);
      expect(found).toBeDefined();
      return found?.ts ?? '';
    },
    lastRead: async (id) =>
      (await client.listConversations()).find((conversation) => conversation.id === id)?.lastReadTs,
    close: async () => {
      client.dispose();
      await desktop.close();
      await door.close();
      await Promise.all(slacks.map((slack) => slack.close()));
    },
  };
};
