import { slackConnectionId } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ForbiddenError,
  NotFoundError,
  ProviderError,
  ReauthorizationRequiredError,
  RateLimitedError,
} from '../../src';
import { CHAT_OTHER_ACCOUNT_MESSAGE } from '../../src/services/chat/connections/chat-connector';
import {
  CHAT_ACCOUNT,
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  CHAT_INPUT,
  type ChatTestEngine,
  createChatTestEngine,
  minutesBefore,
  remoteMessage,
} from '../support/chat';

describe('chat connections', () => {
  let engine: ChatTestEngine;

  beforeEach(() => {
    engine = createChatTestEngine();
  });

  it('verifies the tokens first and never returns them', async () => {
    const connection = await engine.services.connections.connect(CHAT_INPUT);

    expect(connection).toEqual({
      id: CHAT_CONNECTION_ID,
      provider: 'slack',
      workspaceName: 'Acme',
      workspaceUrl: 'https://acme.slack.test',
      workspaceIconUrl: null,
      selfMemberId: 'U1',
      selfName: 'Alica',
      status: 'ok',
      lastError: null,
      canWrite: true,
      agentAccess: false,
      showAll: true,
    });
    expect(engine.secrets.stored.get(CHAT_CONNECTION_ID)).toEqual(CHAT_INPUT);
    expect(await engine.services.connections.list()).toEqual([connection]);
    expect(engine.events.published).toEqual([
      { type: 'connection.changed', connectionId: CHAT_CONNECTION_ID },
    ]);
  });

  it('stores nothing when the verification fails', async () => {
    engine.provider.failures.set('verify', new ReauthorizationRequiredError('Neplatný token'));

    await expect(engine.services.connections.connect(CHAT_INPUT)).rejects.toBeInstanceOf(
      ReauthorizationRequiredError,
    );
    expect(await engine.services.connections.list()).toEqual([]);
    expect(engine.secrets.stored.size).toBe(0);
    expect(engine.events.published).toEqual([]);
  });

  it('removes the new connection when the secret cannot be stored', async () => {
    engine.secrets.failSet = new ProviderError('Kľúčenka je zamknutá');

    await expect(engine.services.connections.connect(CHAT_INPUT)).rejects.toBeInstanceOf(
      ProviderError,
    );
    expect(await engine.services.connections.list()).toEqual([]);
  });

  it('keeps the preferences when the same account is connected again', async () => {
    await engine.connect();
    await engine.services.connections.update({
      id: CHAT_CONNECTION_ID,
      agentAccess: true,
      showAll: false,
    });

    const again = await engine.services.connections.connect({
      ...CHAT_INPUT,
      userToken: 'xoxp-test-2',
    });

    expect(again).toMatchObject({ agentAccess: true, showAll: false, status: 'ok' });
    expect(engine.secrets.stored.get(CHAT_CONNECTION_ID)?.userToken).toBe('xoxp-test-2');
    expect(await engine.services.connections.list()).toHaveLength(1);
  });

  it('changes nothing when the tokens belong to another account than expected', async () => {
    const other = slackConnectionId('T2', 'U9');
    await engine.connect();
    engine.provider.account = { ...CHAT_ACCOUNT, connectionId: other, externalWorkspaceId: 'T2' };
    await engine.services.connections.connect({ ...CHAT_INPUT, userToken: 'xoxp-other-1' });
    const before = await engine.services.connections.list();
    engine.events.clear();

    await expect(
      engine.services.connections.connect({
        ...CHAT_INPUT,
        userToken: 'xoxp-other-2',
        expectedConnectionId: CHAT_CONNECTION_ID,
      }),
    ).rejects.toThrow(CHAT_OTHER_ACCOUNT_MESSAGE);

    expect(engine.secrets.stored.get(other)?.userToken).toBe('xoxp-other-1');
    expect(engine.secrets.stored.get(CHAT_CONNECTION_ID)).toEqual(CHAT_INPUT);
    expect(await engine.services.connections.list()).toEqual(before);
    expect(engine.events.published).toEqual([]);
  });

  it('stores only the tokens when the expected account answers', async () => {
    await engine.connect();
    const renewed = { ...CHAT_INPUT, userToken: 'xoxp-test-2' };

    await engine.services.connections.connect({
      ...renewed,
      expectedConnectionId: CHAT_CONNECTION_ID,
    });

    expect(engine.secrets.stored.get(CHAT_CONNECTION_ID)).toEqual(renewed);
  });

  it('deletes the data and the secret on disconnect', async () => {
    engine.provider.messages = [remoteMessage(minutesBefore(5))];
    engine.provider.emoji = [{ name: 'relay', url: 'https://acme.slack.test/relay.png' }];
    await engine.connect();
    await engine.sync.syncEmoji(CHAT_CONNECTION_ID);
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    await engine.services.messages.markRead({
      conversationId: CHAT_CHANNEL_ID,
      ts: engine.provider.tsNow(),
    });

    const connection = await engine.repositories.connections.findById(CHAT_CONNECTION_ID);

    await engine.services.connections.disconnect({ id: CHAT_CONNECTION_ID });

    expect(engine.provider.requests('release')).toEqual([
      { connectionId: CHAT_CONNECTION_ID, connectedAt: connection?.createdAt },
    ]);
    const { tables } = engine.repositories;
    expect(tables.connections.size).toBe(0);
    expect(tables.conversations.size).toBe(0);
    expect(tables.messages.size).toBe(0);
    expect(tables.members.size).toBe(0);
    expect(tables.emoji.size).toBe(0);
    expect(tables.syncStates.size).toBe(0);
    expect(engine.secrets.stored.size).toBe(0);
    expect(engine.timers.size).toBe(0);
    await expect(
      engine.services.connections.disconnect({ id: CHAT_CONNECTION_ID }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('drops an answer that arrives after the disconnect', async () => {
    await engine.connect();
    engine.provider.messages = [remoteMessage(minutesBefore(1))];
    engine.provider.gates.set('members', () =>
      engine.services.connections.disconnect({ id: CHAT_CONNECTION_ID }),
    );

    await expect(engine.sync.syncMembers(CHAT_CONNECTION_ID)).rejects.toThrow(NotFoundError);

    expect(engine.repositories.tables.members.size).toBe(0);
  });

  it('marks the connection as failed when the token is revoked', async () => {
    await engine.connect();
    engine.provider.failures.set('history', new ReauthorizationRequiredError('Token je zrušený'));

    await expect(engine.sync.syncConversation(CHAT_CHANNEL_ID)).rejects.toBeInstanceOf(
      ReauthorizationRequiredError,
    );
    expect(await engine.services.connections.list()).toMatchObject([
      { status: 'error', lastError: 'Token je zrušený' },
    ]);
    expect(await engine.sync.runnableConnections()).toEqual([]);
  });

  it('ignores a revoked token that was replaced meanwhile', async () => {
    await engine.connect();
    engine.provider.failures.set('history', new ReauthorizationRequiredError('Token je zrušený'));
    engine.provider.gates.set('history', () =>
      engine.secrets.set(CHAT_CONNECTION_ID, { ...CHAT_INPUT, userToken: 'xoxp-test-2' }),
    );

    await expect(engine.sync.syncConversation(CHAT_CHANNEL_ID)).rejects.toBeInstanceOf(
      ReauthorizationRequiredError,
    );
    expect(await engine.services.connections.list()).toMatchObject([{ status: 'ok' }]);
  });

  it('keeps the connection healthy on a rate limit', async () => {
    await engine.connect();
    engine.provider.failures.set('history', new RateLimitedError('Pomaly'));

    await expect(engine.sync.syncConversation(CHAT_CHANNEL_ID)).rejects.toBeInstanceOf(
      RateLimitedError,
    );
    expect(await engine.services.connections.list()).toMatchObject([{ status: 'ok' }]);
  });

  it('reports a missing secret instead of calling the provider', async () => {
    await engine.connect();
    await engine.secrets.delete(CHAT_CONNECTION_ID);

    await expect(engine.sync.syncMembers(CHAT_CONNECTION_ID)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(await engine.services.connections.list()).toMatchObject([{ status: 'error' }]);
  });

  it('keeps the visibility chosen by the owner across directory syncs', async () => {
    await engine.connect();
    await engine.services.conversations.setVisible({ id: CHAT_CHANNEL_ID, visible: true });
    await engine.sync.syncConversations(CHAT_CONNECTION_ID);

    const conversations = await engine.services.conversations.list();
    expect(conversations.find(({ id }) => id === CHAT_CHANNEL_ID)?.visible).toBe(true);
    expect(conversations.find(({ kind }) => kind === 'direct')?.name).toBe('Boris');
  });

  it('keeps the stored directory when the listing fails', async () => {
    await engine.connect();
    engine.provider.failures.set('conversations', new ProviderError('Výpadok'));

    await expect(engine.sync.syncConversations(CHAT_CONNECTION_ID)).rejects.toBeInstanceOf(
      ProviderError,
    );
    expect(await engine.services.conversations.list()).toHaveLength(2);
  });
});
