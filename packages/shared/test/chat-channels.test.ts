import { describe, expect, it } from 'vitest';
import {
  ChatConversationIdSchema,
  MAX_CHAT_FILE_BYTES,
  MAX_CHAT_TEXT_LENGTH,
  NO_RUN_FACTS,
  parseChatConversationId,
} from '../src/domain';
import { ipcInvokeChannels, ipcStreamChannels } from '../src/ipc';

const conversationId = ChatConversationIdSchema.parse('slack_T0TEAM_U0SELF:C0GENERAL');
const TS = '1767340800.000100';
const messageId = `${conversationId}:${TS}`;

const namesUnder = (prefix: string): string[] =>
  Object.keys(ipcInvokeChannels).filter((name) => name.startsWith(prefix));

describe('chat channels', () => {
  it('exposes exactly the agreed calls', () => {
    expect(namesUnder('local.chat.').sort()).toEqual([
      'local.chat.connections.connect',
      'local.chat.connections.disconnect',
      'local.chat.connections.list',
      'local.chat.connections.update',
      'local.chat.conversations.list',
      'local.chat.conversations.setVisible',
      'local.chat.emoji.list',
      'local.chat.files.read',
      'local.chat.members.list',
      'local.chat.messages.around',
      'local.chat.messages.attention',
      'local.chat.messages.edit',
      'local.chat.messages.list',
      'local.chat.messages.markRead',
      'local.chat.messages.markThreadRead',
      'local.chat.messages.permalink',
      'local.chat.messages.react',
      'local.chat.messages.remove',
      'local.chat.messages.search',
      'local.chat.messages.send',
      'local.chat.messages.thread',
    ]);
  });

  it('bounds a page of messages to one hundred', () => {
    const { input } = ipcInvokeChannels['local.chat.messages.list'];
    const page = { conversationId, before: null, limit: 100 };

    expect(input.safeParse(page).success).toBe(true);
    expect(input.safeParse({ ...page, before: TS }).success).toBe(true);
    expect(input.safeParse({ ...page, limit: 101 }).success).toBe(false);
    expect(input.safeParse({ ...page, limit: 0 }).success).toBe(false);
    expect(input.safeParse({ conversationId, limit: 10 }).success).toBe(false);
  });

  it('accepts a search of one conversation and only the known sources', () => {
    const { input } = ipcInvokeChannels['local.chat.messages.search'];
    const search = { query: 'kôň', connectionId: null, limit: 20 };

    expect(input.safeParse(search).success).toBe(true);
    expect(input.safeParse({ ...search, conversationId, source: 'stored' }).success).toBe(true);
    expect(input.safeParse({ ...search, source: 'provider' }).success).toBe(true);
    expect(input.safeParse({ ...search, source: 'elsewhere' }).success).toBe(false);
    expect(input.safeParse({ ...search, conversationId: 'C1' }).success).toBe(false);
  });

  it('refuses a search of a conversation from another workspace', () => {
    const { input } = ipcInvokeChannels['local.chat.messages.search'];
    const search = { query: 'kôň', limit: 20, conversationId };
    const { connectionId } = parseChatConversationId(conversationId);

    expect(input.safeParse({ ...search, connectionId }).success).toBe(true);
    expect(input.safeParse({ ...search, connectionId: 'slack_T9_U9' }).success).toBe(false);
  });

  it('refuses empty and oversized outgoing text and keeps the rest as typed', () => {
    const { input } = ipcInvokeChannels['local.chat.messages.send'];
    const draft = { conversationId, threadTs: null, text: '  kód\n', alsoInChannel: false };

    expect(input.parse(draft).text).toBe('  kód\n');
    expect(input.safeParse({ ...draft, text: ' \n ' }).success).toBe(false);
    expect(input.safeParse({ ...draft, text: 'x'.repeat(MAX_CHAT_TEXT_LENGTH) }).success).toBe(
      true,
    );
    expect(input.safeParse({ ...draft, text: 'x'.repeat(MAX_CHAT_TEXT_LENGTH + 1) }).success).toBe(
      false,
    );
  });

  it('reports an uncertain delivery without a message', () => {
    const { output } = ipcInvokeChannels['local.chat.messages.send'];

    expect(output.safeParse({ status: 'uncertain' }).success).toBe(true);
    expect(output.safeParse({ status: 'sent' }).success).toBe(false);
  });

  it('refers to messages by their full id', () => {
    const react = ipcInvokeChannels['local.chat.messages.react'].input;

    expect(react.safeParse({ messageId, name: 'tada', active: true }).success).toBe(true);
    expect(react.safeParse({ messageId: TS, name: 'tada', active: true }).success).toBe(false);
  });

  it('leaves out settings that an update does not mention', () => {
    const { input } = ipcInvokeChannels['local.chat.connections.update'];

    expect(input.parse({ id: 'slack_T0TEAM_U0SELF', showAll: false })).toEqual({
      id: 'slack_T0TEAM_U0SELF',
      showAll: false,
    });
  });

  it('returns file content only as bounded bytes', () => {
    const { output } = ipcInvokeChannels['local.chat.files.read'];
    const file = { mimeType: 'image/png', bytes: new Uint8Array([1, 2]) };

    expect(output.safeParse(file).success).toBe(true);
    expect(output.safeParse({ ...file, bytes: 'AQI=' }).success).toBe(false);
    expect(
      output.safeParse({ ...file, bytes: new Uint8Array(MAX_CHAT_FILE_BYTES + 1) }).success,
    ).toBe(false);
  });

  it('streams chat events on their own channel', () => {
    const { event } = ipcStreamChannels['local.chat.events'];

    expect(event.safeParse({ type: 'reset' }).success).toBe(true);
    expect(ipcStreamChannels['local.events'].event.safeParse({ type: 'reset' }).success).toBe(
      false,
    );
  });
});

describe('agent overview channels', () => {
  const run = {
    source: 't3',
    id: 'thread-1',
    title: 'Oprava',
    state: 'needsMe',
    project: null,
    machine: null,
    url: 'https://example.com/threads/1',
    updatedAt: '2026-01-02T08:00:00.000Z',
    detail: null,
    work: null,
  };
  const snapshot = {
    source: 't3',
    status: 'ok',
    detail: null,
    runs: [run],
    checkedAt: '2026-01-02T08:00:00.000Z',
  };

  it('offers reading runs and setting up their sources only', () => {
    expect(namesUnder('local.agents.').sort()).toEqual([
      'local.agents.configure',
      'local.agents.refresh',
      'local.agents.setup',
      'local.agents.signIn',
      'local.agents.signOut',
      'local.agents.snapshot',
    ]);
  });

  it('validates snapshots and their links', () => {
    const { output } = ipcInvokeChannels['local.agents.snapshot'];
    const unsafe = { ...run, url: 'javascript:alert(1)' };

    expect(output.parse([snapshot])).toEqual([
      { ...snapshot, limited: false, runs: [{ ...run, ...NO_RUN_FACTS }] },
    ]);
    expect(output.safeParse([{ ...snapshot, runs: [unsafe] }]).success).toBe(false);
    expect(output.safeParse([{ ...snapshot, status: 'unknown' }]).success).toBe(false);
  });

  it('streams one changed source or a reset', () => {
    const { event } = ipcStreamChannels['local.agents.events'];

    expect(event.safeParse({ type: 'source.changed', snapshot }).success).toBe(true);
    expect(event.safeParse({ type: 'reset' }).success).toBe(true);
    expect(event.safeParse({ type: 'source.changed' }).success).toBe(false);
    expect(event.safeParse({ type: 'source.removed', source: 'hermes' }).success).toBe(true);
    expect(event.safeParse({ type: 'source.removed', source: 'slack' }).success).toBe(false);
  });
});

describe('settings sections', () => {
  it('can open the sections of the new features', () => {
    const { event } = ipcStreamChannels['app.menu.command'];

    ['messenger', 'discord', 'agents'].forEach((section) => {
      expect(event.safeParse({ command: 'open-settings', section }).success).toBe(true);
    });
  });
});
