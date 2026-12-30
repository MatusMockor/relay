import assert from 'node:assert/strict';
import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import { type SlackGateway, startSlackGateway } from './slack-gateway';
import { addPeople, MAREK, OWNER } from './slack-people';
import { CHANNEL_ID, seedAcme, seedBeta, TEXTS } from './slack-seed';

export interface SlackWorld {
  readonly acme: SlackStub;
  readonly beta: SlackStub;
  readonly port: number;
  readonly secrets: readonly string[];
  texts(): string[];
  goOnline(): Promise<void>;
  goOffline(): Promise<void>;
  holdAnswers(): () => void;
  close(): Promise<void>;
}

const textsOf = (stub: SlackStub): string[] =>
  [...stub.messages.values()].flat().map(({ text }) => String(text));

const closeAll = async (stubs: readonly SlackStub[], gateway: SlackGateway): Promise<void> => {
  await gateway.goOffline();
  await Promise.all(stubs.map((stub) => stub.close()));
};

export const startSlackWorld = async (): Promise<SlackWorld> => {
  const [acme, beta] = await Promise.all([startSlackStub(), startSlackStub()]);
  const stubs = [acme, beta];
  stubs.forEach(addPeople);
  seedAcme(acme);
  seedBeta(beta);
  const gateway = await startSlackGateway(stubs);
  return {
    acme,
    beta,
    port: gateway.port,
    secrets: stubs.flatMap(({ self }) => [self.userToken, self.appToken]),
    texts: () => stubs.flatMap(textsOf),
    goOnline: () => gateway.goOnline(),
    goOffline: () => gateway.goOffline(),
    holdAnswers: () => gateway.holdAnswers(),
    close: () => closeAll(stubs, gateway),
  };
};

export interface LiveMessage {
  readonly channel: string;
  readonly user: string;
  readonly text: string;
  readonly threadTs?: string;
}

export const deliverLive = (
  stub: SlackStub,
  message: LiveMessage,
  channelType: 'channel' | 'im' = 'channel',
): void => {
  assert.notEqual(message.user, OWNER);
  const ts = `${String(Math.floor(Date.now() / 1_000))}.000900`;
  const { channel, user, text, threadTs } = message;
  const thread = threadTs === undefined ? {} : { thread_ts: threadTs };
  const stored = stub.messages.get(channel) ?? [];
  stored.push({ type: 'message', ts, user, text, ...thread });
  stub.messages.set(channel, stored);
  stub.socket.sendEvent(
    { type: 'message', channel, channel_type: channelType, ts, user, text, ...thread },
    undefined,
    {
      team_id: stub.team.id,
      authorizations: [{ team_id: stub.team.id, user_id: OWNER, is_bot: false }],
    },
  );
};

export const deliverReply = (acme: SlackStub, rootText: string, text: string): string => {
  const root = acme.messages.get(CHANNEL_ID)?.find((message) => message.text === rootText);
  assert.ok(root, 'the thread has its first message');
  deliverLive(acme, { channel: CHANNEL_ID, user: MAREK, text, threadTs: root.ts });
  return root.ts;
};

export const deliverThreadMention = (acme: SlackStub, text: string): string =>
  deliverReply(acme, TEXTS.root, `<@${OWNER}> ${text}`);
