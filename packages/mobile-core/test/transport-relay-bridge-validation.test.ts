import { randomUUID } from 'node:crypto';
import { AttachmentIdSchema, DEFAULT_TASK_PRIORITY } from '@relay/shared/domain';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createInProcessChannelPair,
  type InProcessChannelPair,
} from '../src/channel/in-process-channel';
import { connectCore, type CoreConnection } from '../src/rn/connect-core';
import { ManualCore } from './support/manual-core';
import { createTestPlatform } from './support/platform-services';
import { RecordingSockets } from './support/recording-sockets';

const MALFORMED = {
  ok: false,
  error: { code: 'internal', message: 'Malformed core reply', delivery: 'uncertain' },
};
const NOW = '2026-12-06T10:00:00.000Z';

interface LogRecord {
  readonly level: string;
  readonly line: string;
}

const threadPage = () => ({
  items: [
    {
      id: 'thread-1',
      accountId: 'account-1',
      subject: 'Faktúra',
      participants: [{ name: 'Jana', email: 'jana@example.test' }],
      lastSender: null,
      lastMessageAt: NOW,
      messageCount: 2,
      unread: true,
      snippet: 'Dobrý deň',
      aiOneLiner: null,
      jiraKey: null,
      jiraActor: null,
      splitIds: [],
      labelIds: [],
      state: 'inbox',
      remindAt: null,
      hasDraft: false,
    },
  ],
  nextCursor: null,
});

const taskWithoutPriority = () => ({
  id: 'task-1',
  userId: 'user-1',
  threadId: null,
  jiraKey: null,
  title: 'Odpovedať',
  aiWhat: null,
  state: 'open',
  source: 'manual',
  createdAt: NOW,
  updatedAt: NOW,
});

const accountRemoved = () => ({
  type: 'account.removed',
  at: NOW,
  data: { accountId: randomUUID() },
});

describe('TransportRelayBridge payload validation', () => {
  let pair: InProcessChannelPair<unknown, unknown>;
  let core: ManualCore;
  let connection: CoreConnection;
  let logs: LogRecord[];

  const sentCalls = async (count: number) => {
    await vi.waitFor(() => {
      expect(core.received).toHaveLength(count);
    });
  };

  beforeEach(() => {
    pair = createInProcessChannelPair<unknown, unknown>({ clone: structuredClone });
    core = new ManualCore(pair.core);
    logs = [];
    connection = connectCore({
      channel: pair.app,
      platform: createTestPlatform(),
      sockets: new RecordingSockets(),
      log: (level, line) => logs.push({ level, line }),
    });
  });

  it('refuses an invoke result that does not match the channel output', async () => {
    const pending = connection.bridge.invoke('local.accounts.list');
    await sentCalls(1);

    core.post({ type: 'invoke.result', id: 1, result: { ok: true, data: [{ nope: 1 }] } });

    expect(await pending).toEqual(MALFORMED);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.level).toBe('warn');
    expect(logs[0]?.line).toContain('local.accounts.list');
    expect(logs[0]?.line).toContain('0.id');
    expect(logs[0]?.line).not.toContain('nope');
  });

  it('names at most ten issue paths in the log line', async () => {
    const pending = connection.bridge.invoke('local.accounts.list');
    await sentCalls(1);

    core.post({
      type: 'invoke.result',
      id: 1,
      result: { ok: true, data: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
    });

    expect(await pending).toEqual(MALFORMED);
    expect(logs[0]?.line).toContain('9 (+2 more)');
    expect(logs[0]?.line).not.toContain('10');
  });

  it('passes a valid result through', async () => {
    const pending = connection.bridge.invoke('local.threads.list', { view: 'inbox' });
    await sentCalls(1);

    core.post({ type: 'invoke.result', id: 1, result: { ok: true, data: threadPage() } });

    expect(await pending).toEqual({ ok: true, data: threadPage() });
    expect(logs).toEqual([]);
  });

  it('applies defaults like the core does', async () => {
    const pending = connection.bridge.invoke('local.tasks.list', {});
    await sentCalls(1);

    core.post({
      type: 'invoke.result',
      id: 1,
      result: { ok: true, data: { items: [taskWithoutPriority()], nextCursor: null } },
    });

    const result = await pending;
    expect(result.ok && result.data.items[0]?.priority).toBe(DEFAULT_TASK_PRIORITY);
  });

  it('drops a stream event that does not match and keeps the stream open', async () => {
    const events: unknown[] = [];
    const onError = vi.fn();
    connection.bridge.subscribe('local.events', {
      onEvent: (event) => events.push(event),
      onError,
    });
    await sentCalls(1);
    const [streamId] = core.streamIds();
    const valid = accountRemoved();

    core.post({
      type: 'stream.message',
      message: { streamId, kind: 'event', event: { type: 'bogus' } },
    });
    core.post({ type: 'stream.message', message: { streamId, kind: 'event', event: valid } });

    await vi.waitFor(() => {
      expect(events).toEqual([valid]);
    });
    expect(onError).not.toHaveBeenCalled();
    expect(logs).toHaveLength(1);
    expect(logs[0]?.level).toBe('warn');
    expect(logs[0]?.line).toContain('local.events');
    expect(logs[0]?.line).not.toContain('bogus');
    expect(core.types()).toEqual(['stream.start']);
  });

  it('validates a mobile result against the request kind', async () => {
    const pending = connection.request({
      kind: 'attachment.file',
      attachmentId: AttachmentIdSchema.parse('attachment-1'),
      maxBytes: 1_000,
      folder: 'folder-0001',
    });
    await sentCalls(1);

    core.post({ type: 'mobile.result', id: 1, result: { ok: true, data: { status: 'gone' } } });

    expect(await pending).toEqual(MALFORMED);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.line).toContain('attachment.file');
  });
});
