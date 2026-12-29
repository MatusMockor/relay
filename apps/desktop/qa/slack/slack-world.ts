import assert from 'node:assert/strict';
import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import { type SlackGateway, startSlackGateway } from './slack-gateway';
import { addPeople, OWNER } from './slack-people';
import { seedAcme, seedBeta } from './slack-seed';

export interface SlackWorld {
  readonly acme: SlackStub;
  readonly beta: SlackStub;
  readonly port: number;
  readonly secrets: readonly string[];
  texts(): string[];
  goOnline(): Promise<void>;
  goOffline(): Promise<void>;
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
    close: () => closeAll(stubs, gateway),
  };
};

export const deliverLive = (
  stub: SlackStub,
  message: { readonly channel: string; readonly user: string; readonly text: string },
  channelType: 'channel' | 'im' = 'channel',
): void => {
  assert.notEqual(message.user, OWNER);
  const ts = `${String(Math.floor(Date.now() / 1_000))}.000900`;
  const { channel, user, text } = message;
  const stored = stub.messages.get(channel) ?? [];
  stored.push({ type: 'message', ts, user, text });
  stub.messages.set(channel, stored);
  stub.socket.sendEvent(
    { type: 'message', channel, channel_type: channelType, ts, user, text },
    undefined,
    {
      team_id: stub.team.id,
      authorizations: [{ team_id: stub.team.id, user_id: OWNER, is_bot: false }],
    },
  );
};
