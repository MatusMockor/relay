import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import type { ChatConversation } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { engineChatToolBackend } from '../src/chat/engine-chat-tools';
import { SocketChatToolBackend } from '../src/chat/socket-chat-tool-backend';
import {
  MAIL_MCP_CHAT_FLAG,
  MAIL_MCP_TOKEN_ENV,
  runRelayMailMcp,
} from '../src/cli/run-relay-mail-mcp';
import { MailToolSocketHost } from '../src/socket/mail-tool-socket-host';
import { SocketToolConnection } from '../src/socket/socket-tool-connection';
import { USER_A } from './support/fixtures';
import { InMemoryChat } from './support/in-memory-chat';
import { InMemoryMail } from './support/in-memory-mail';
import { backendFor, firstText } from './support/mcp-client';
import { StreamClientTransport } from './support/stream-client-transport';

const TOKEN = 'chat-secret';
const THREAD_TS = '1782000001.000100';

describe('chat tools over the local socket', () => {
  let dir: string;
  let path: string;
  let host: MailToolSocketHost;
  let chat: InMemoryChat;
  let conversation: ChatConversation;

  const startHost = async (withChat: boolean) => {
    host = new MailToolSocketHost({
      path,
      token: TOKEN,
      backend: backendFor(new InMemoryMail(), USER_A),
      ...(withChat
        ? { chat: engineChatToolBackend(chat, () => Promise.resolve(chat.enabled)) }
        : {}),
    });
    await host.listen();
  };

  const startCli = async (flags: readonly string[]) => {
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const running = await runRelayMailMcp({
      argv: ['--socket', path, ...flags],
      env: { [MAIL_MCP_TOKEN_ENV]: TOKEN },
      stdin,
      stdout,
    });
    const client = new Client({ name: 'relay-cli-test', version: '0.0.0' });
    await client.connect(new StreamClientTransport(stdout, stdin));
    return {
      client,
      close: async () => {
        await client.close();
        await running.close();
      },
    };
  };

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'relay-chat-sock-'));
    path = join(dir, 'mail.sock');
    chat = new InMemoryChat();
    conversation = chat.addConversation(chat.addConnection('slack_T1_U1'), 'C1');
    chat.addMessage(conversation.id, THREAD_TS, { text: 'Faktúra' });
  });

  afterEach(async () => {
    await host.close();
    await rm(dir, { recursive: true, force: true });
  });

  it('carries every chat method through the socket', async () => {
    await startHost(true);
    const connection = await SocketToolConnection.connect(path, TOKEN);
    const remote = new SocketChatToolBackend(connection);

    const list = await remote.listConversations({
      connectionId: null,
      name: null,
      unreadOnly: false,
      limit: 10,
    });
    const page = await remote.getMessages({
      conversationId: conversation.id,
      before: null,
      limit: 10,
    });
    const thread = await remote.getThread({
      conversationId: conversation.id,
      threadTs: THREAD_TS,
    });
    const found = await remote.search({ query: 'Faktúra', connectionId: null, limit: 10 });

    expect(list.conversations).toEqual([conversation]);
    expect(page?.messages.map((message) => message.text)).toEqual(['Faktúra']);
    expect(thread?.messages).toEqual(page?.messages);
    expect(found.hits.map((hit) => hit.conversationId)).toEqual([conversation.id]);
    connection.close();
  });

  it('registers the chat tools in the CLI only with the chat flag', async () => {
    await startHost(true);
    const plain = await startCli([]);
    const withChat = await startCli([MAIL_MCP_CHAT_FLAG]);

    const plainTools = (await plain.client.listTools()).tools;
    const chatTools = (await withChat.client.listTools()).tools;
    const result = await withChat.client.callTool({
      name: 'get_chat_messages',
      arguments: { conversationId: conversation.id },
    });

    expect(plainTools).toHaveLength(8);
    expect(chatTools).toHaveLength(12);
    expect(firstText(result.content)).toContain('"text":"Faktúra"');
    await plain.close();
    await withChat.close();
  });

  it('refuses chat calls from a running CLI after the feature is turned off', async () => {
    await startHost(true);
    const running = await startCli([MAIL_MCP_CHAT_FLAG]);
    chat.enabled = false;

    const result = await running.client.callTool({
      name: 'search_chat',
      arguments: { query: 'Faktúra' },
    });

    expect(result.isError).toBe(true);
    expect(firstText(result.content)).toBe('Chat tools are turned off in Relay');
    await running.close();
  });

  it('rejects chat methods on a host without a chat backend', async () => {
    await startHost(false);
    const connection = await SocketToolConnection.connect(path, TOKEN);

    await expect(
      new SocketChatToolBackend(connection).search({
        query: 'Faktúra',
        connectionId: null,
        limit: 1,
      }),
    ).rejects.toThrow('Chat tools are not available');
    connection.close();
  });
});
