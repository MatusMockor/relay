import { beforeEach, describe, expect, it } from 'vitest';
import { ConflictError } from '../../src';
import {
  CHAT_CONNECTION_ID,
  CHAT_INPUT,
  type ChatTestEngine,
  createChatTestEngine,
} from '../support/chat';

const RENEWED = { ...CHAT_INPUT, userToken: 'xoxp-test-2' };

describe('reconnecting a workspace that is being disconnected', () => {
  let engine: ChatTestEngine;

  const reconnect = () =>
    engine.services.connections.connect({ ...RENEWED, expectedConnectionId: CHAT_CONNECTION_ID });
  const disconnect = () => engine.services.connections.disconnect({ id: CHAT_CONNECTION_ID });

  const expectNothingConnected = async (): Promise<void> => {
    expect(await engine.services.connections.list()).toEqual([]);
    expect(engine.secrets.stored.size).toBe(0);
    expect(await engine.sync.runnableConnections()).toEqual([]);
    expect(engine.provider.openSessions()).toBe(0);
    expect(engine.timers.size).toBe(0);
  };

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
  });

  it('stays disconnected when the tokens are verified after the disconnect', async () => {
    engine.provider.gates.set('verify', disconnect);

    await expect(reconnect()).rejects.toBeInstanceOf(ConflictError);

    await expectNothingConnected();
  });

  it('stays disconnected when the disconnect comes while the tokens are being stored', async () => {
    let disconnected: Promise<void> = Promise.resolve();
    engine.secrets.beforeSet = () => {
      disconnected = disconnect();
      return Promise.resolve();
    };

    await reconnect();
    await disconnected;

    await expectNothingConnected();
  });

  it('keeps the tokens of a workspace that was connected again meanwhile', async () => {
    const newer = { ...CHAT_INPUT, userToken: 'xoxp-test-3' };
    engine.provider.gates.set('verify', async () => {
      engine.provider.gates.delete('verify');
      await disconnect();
      engine.clock.advance(1_000);
      await engine.services.connections.connect(newer);
    });

    await expect(reconnect()).rejects.toBeInstanceOf(ConflictError);

    expect(engine.secrets.stored.get(CHAT_CONNECTION_ID)).toEqual(newer);
  });

  it('asks nobody about the tokens of a workspace that is already disconnected', async () => {
    await disconnect();
    const verified = engine.provider.count('verify');

    await expect(reconnect()).rejects.toBeInstanceOf(ConflictError);

    expect(engine.provider.count('verify')).toBe(verified);
    await expectNothingConnected();
  });
});
