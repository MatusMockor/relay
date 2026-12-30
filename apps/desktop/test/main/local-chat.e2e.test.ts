import { DefaultAiRunnerRegistry } from '@relay/ai';
import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import { SocketChatToolBackend, SocketToolConnection } from '@relay/mcp-mail';
import type { ChatConnection, ChatEvent } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AesTestCipher } from './support/aes-test-cipher';
import { type LocalRuntimeHarness, startLocalRuntime } from './support/local-runtime-harness';
import { RecordingAiRunner } from './support/recording-ai-runner';
import { runAi } from './support/run-ai';
import { slackStubProviders } from './support/stub-slack';
import { createTempDir, type TempDir } from './support/temp-dir';

const expectOk = <T>(result: { ok: true; data: T } | { ok: false; error: unknown }): T => {
  expect(result).toMatchObject({ ok: true });
  return (result as { ok: true; data: T }).data;
};

const recentTs = (secondsAgo: number): string =>
  `${String(Math.floor(Date.now() / 1_000) - secondsAgo)}.000100`;

describe('local mode chat (SQLite + Slack stub)', () => {
  let dir: TempDir;
  let slack: SlackStub;
  let harness: LocalRuntimeHarness;
  let runner: RecordingAiRunner;
  const cipher = new AesTestCipher();

  const start = async () => {
    harness = startLocalRuntime(dir, {
      cipher,
      withMailTools: true,
      aiRunners: new DefaultAiRunnerRegistry([runner]),
      chatProviders: slackStubProviders(slack),
    });
    await harness.runtime.start();
  };

  const setChat = async (chat: boolean, mode: 'local' | 'synced' = 'local') => {
    expectOk(
      await harness.bridge.invoke('settings.device.set', {
        mode,
        hiddenSources: chat ? [] : ['slack'],
      }),
    );
  };

  const connect = async (): Promise<ChatConnection> =>
    expectOk(
      await harness.bridge.invoke('local.chat.connections.connect', {
        provider: 'slack',
        userToken: slack.self.userToken,
        appToken: slack.self.appToken,
      }),
    );

  const conversation = async (name: string) => {
    const list = expectOk(await harness.bridge.invoke('local.chat.conversations.list'));
    const found = list.find((item) => item.name === name);
    expect(found).toBeDefined();
    return found as NonNullable<typeof found>;
  };

  const openTools = async () => {
    const endpoint = harness.runtime.mailToolsEndpoint;
    const path = endpoint?.args[endpoint.args.indexOf('--socket') + 1] ?? '';
    const token = endpoint?.env.RELAY_MAIL_MCP_TOKEN ?? '';
    const connection = await SocketToolConnection.connect(path, token);
    return {
      tools: new SocketChatToolBackend(connection),
      close: () => {
        connection.close();
      },
    };
  };

  const offeredEndpoint = async () => {
    const outcome = await runAi(harness.bridge, {
      input: { kind: 'rewrite', text: 'ahoj', instruction: 'formálne', draftId: null },
      runner: 'claude',
    });
    expect(outcome.error).toBeNull();
    return runner.requests.at(-1)?.mailTools;
  };

  beforeEach(async () => {
    dir = await createTempDir();
    slack = await startSlackStub();
    slack.conversations.push({ id: 'C1', name: 'vyvoj', is_channel: true, is_member: true });
    slack.messages.set('C1', [
      { type: 'message', ts: recentTs(120), user: 'U0OWNER', text: 'Faktúra je hotová' },
    ]);
    runner = new RecordingAiRunner();
    await start();
  });

  afterEach(async () => {
    await harness.close();
    await slack.close();
    await dir.remove();
  });

  it('is on by default without Slack traffic or agent tools until a workspace is connected', async () => {
    expectOk(await harness.bridge.invoke('settings.device.set', { mode: 'local' }));

    expect(expectOk(await harness.bridge.invoke('local.chat.connections.list'))).toEqual([]);
    expect(slack.requests).toEqual([]);
    expect(slack.socket.connectionCount).toBe(0);
    expect(await offeredEndpoint()).toEqual(harness.runtime.mailToolsEndpoint);
    expect(harness.runtime.mailToolsEndpoint?.args).not.toContain('--chat');
  });

  it('refuses every call and contacts nobody while Slack is hidden', async () => {
    await setChat(false);
    const list = await harness.bridge.invoke('local.chat.connections.list');
    const attempt = await harness.bridge.invoke('local.chat.connections.connect', {
      provider: 'slack',
      userToken: slack.self.userToken,
      appToken: slack.self.appToken,
    });

    expect(list).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    expect(attempt).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    expect(slack.requests).toEqual([]);
    expect(await offeredEndpoint()).toEqual(harness.runtime.mailToolsEndpoint);
  });

  it('tells only that the hidden Slack is set up', async () => {
    await setChat(true);
    expect(expectOk(await harness.bridge.invoke('local.sources.setUp'))).toEqual([]);
    await connect();
    await setChat(false);

    expect(expectOk(await harness.bridge.invoke('local.sources.setUp'))).toEqual(['slack']);
  });

  it('stays off in synced mode even while Slack is visible', async () => {
    await setChat(true, 'synced');

    expect(await harness.bridge.invoke('local.chat.connections.list')).toMatchObject({
      ok: false,
      error: { code: 'forbidden' },
    });
    expect(slack.requests).toEqual([]);
  });

  it('connects, streams live messages and keeps the connection over a restart', async () => {
    await setChat(true);
    const events: ChatEvent[] = [];
    const stop = harness.bridge.subscribe('local.chat.events', {
      onEvent: (event) => events.push(event),
    });
    const connection = await connect();
    await vi.waitFor(() => {
      expect(slack.socket.connectionCount).toBe(1);
    });
    const channel = await vi.waitFor(() => conversation('vyvoj'));
    slack.socket.sendEvent({
      type: 'message',
      channel: 'C1',
      channel_type: 'channel',
      ts: recentTs(1),
      user: 'U0OWNER',
      text: 'Nová živá správa',
    });
    await vi.waitFor(() => {
      expect(events).toContainEqual({
        type: 'messages.changed',
        conversationId: channel.id,
        threadTs: null,
        changes: [{ ts: expect.any(String) as string, kind: 'added' }],
      });
    });
    stop();

    await harness.close();
    await start();

    expect(expectOk(await harness.bridge.invoke('local.chat.connections.list'))).toEqual([
      expect.objectContaining({ id: connection.id, workspaceName: 'Acme' }),
    ]);
    await vi.waitFor(() => {
      expect(slack.socket.connectionCount).toBe(1);
    });
  });

  it('never hands the tokens to the renderer or the log', async () => {
    await setChat(true);
    const connection = await connect();
    const listed = await harness.bridge.invoke('local.chat.connections.list');
    const byId = await harness.bridge.invoke('secure.get', { key: connection.id });
    const byNamespace = await harness.bridge.invoke('secure.get', { key: 'chat' });

    expect(byId).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
    expect(byNamespace).toEqual({ ok: true, data: { value: null } });
    const visible = JSON.stringify([connection, listed, harness.logs.messages()]);
    expect(visible).not.toContain(slack.self.userToken);
    expect(visible).not.toContain(slack.self.appToken);

    expectOk(await harness.bridge.invoke('local.chat.connections.disconnect', connection));
    expect(await harness.runtime.chat.runtime.services.connections.list()).toEqual([]);
  });

  it('switches the agent tools on and off without a restart', async () => {
    await setChat(true);
    const connection = await connect();
    const channel = await vi.waitFor(() => conversation('vyvoj'));
    expectOk(
      await harness.bridge.invoke('local.chat.connections.update', {
        id: connection.id,
        showAll: true,
      }),
    );
    expect(await offeredEndpoint()).toEqual(harness.runtime.mailToolsEndpoint);
    const { tools, close } = await openTools();
    const read = { conversationId: channel.id, before: null, limit: 10 };
    expect(await tools.getMessages(read)).toBeNull();

    const allow = { id: connection.id, agentAccess: true };
    expectOk(await harness.bridge.invoke('local.chat.connections.update', allow));
    expect(await offeredEndpoint()).toEqual(
      expect.objectContaining({
        chatTools: true,
        args: [...(harness.runtime.mailToolsEndpoint?.args ?? []), '--chat'],
      }),
    );
    const page = await tools.getMessages(read);
    expect(page?.messages.map((message) => message.text)).toContain('Faktúra je hotová');

    await setChat(false);
    await expect(tools.getMessages(read)).rejects.toThrow('turned off');
    expect(await offeredEndpoint()).toEqual(harness.runtime.mailToolsEndpoint);
    await vi.waitFor(() => {
      expect(slack.socket.connectionCount).toBe(0);
    });

    await setChat(true);
    expect((await tools.getMessages(read))?.conversation.id).toBe(channel.id);
    close();
  });

  it('writes nothing to Slack while an agent reads', async () => {
    await setChat(true);
    const connection = await connect();
    const channel = await vi.waitFor(() => conversation('vyvoj'));
    expectOk(
      await harness.bridge.invoke('local.chat.connections.update', {
        id: connection.id,
        agentAccess: true,
        showAll: true,
      }),
    );
    const { tools, close } = await openTools();
    await tools.listConversations({ connectionId: null, name: null, unreadOnly: false, limit: 10 });
    const page = await tools.getMessages({ conversationId: channel.id, before: null, limit: 10 });
    await tools.getThread({
      conversationId: channel.id,
      threadTs: page?.messages[0]?.ts ?? recentTs(0),
    });
    await tools.search({ query: 'Faktúra', connectionId: null, limit: 10 });
    close();

    const writes = slack.requests
      .map((request) => request.method)
      .filter((method) => /^(chat\.(?!getPermalink)|reactions\.|conversations\.mark)/.test(method));
    expect(writes).toEqual([]);
  });
});
