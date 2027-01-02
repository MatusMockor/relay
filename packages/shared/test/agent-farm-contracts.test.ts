import { describe, expect, it } from 'vitest';
import {
  AgentRunSchema,
  AgentWorkDetailSchema,
  AgentWorkSearchInputSchema,
  defaultAgentNotifications,
  mergeAgentNotifications,
  NO_RUN_FACTS,
  NO_WORK_FACTS,
} from '../src/domain';
import { ipcInvokeChannels, ipcStreamChannels } from '../src/ipc';

const RUN = {
  source: 'paperclip',
  id: 'company/run/1',
  title: 'Porovnanie ponúk',
  state: 'working',
  project: null,
  machine: null,
  url: null,
  updatedAt: '2026-12-29T10:00:00.000Z',
  detail: null,
};

const DETAIL = {
  ref: { source: 'hermes', profile: 'default', sessionId: 'session-1' },
  sourceKey: 'source-1',
  title: 'Porovnanie ponúk',
  state: 'done',
  place: null,
  code: null,
  priority: null,
  startedAt: null,
  updatedAt: '2026-12-29T10:00:00.000Z',
  agent: null,
  entries: [],
  hasEarlier: false,
  requests: [],
  working: false,
  stopKey: null,
  reply: { allowed: true },
  replyKey: 'open',
  replyNotice: null,
  acceptsFiles: true,
};

describe('contracts for managing many agents', () => {
  it('fills in what an older reading does not say', () => {
    expect(AgentRunSchema.parse(RUN)).toMatchObject(NO_RUN_FACTS);
    expect(AgentWorkDetailSchema.parse(DETAIL)).toMatchObject(NO_WORK_FACTS);
  });

  it('keeps a changed notification and the rest as it was', () => {
    const current = { ...defaultAgentNotifications(), done: true };

    expect(mergeAgentNotifications(current, { muted: ['hermes'] })).toEqual({
      waiting: true,
      failed: true,
      done: true,
      muted: ['hermes'],
    });
  });

  it('searches for a trimmed text only', () => {
    const search = (query: string) =>
      AgentWorkSearchInputSchema.safeParse({ source: 'hermes', query });

    expect(search('  ponuka ').data?.query).toBe('ponuka');
    expect(search('   ').success).toBe(false);
    expect(search('a'.repeat(201)).success).toBe(false);
  });

  it('asks one source or all of them for recipients', () => {
    const { input } = ipcInvokeChannels['local.agentWork.targets'];

    expect(input.safeParse(undefined).success).toBe(true);
    expect(input.safeParse({ source: 'hermes' }).success).toBe(true);
    expect(input.safeParse({ source: 't3' }).success).toBe(false);
  });

  it('opens one run or the whole list from a notification', () => {
    const { event } = ipcStreamChannels['local.agents.openRequested'];

    expect(event.safeParse({ run: 't3:machine/thread', work: null }).success).toBe(true);
    expect(event.safeParse({ run: null, work: null }).success).toBe(true);
  });
});
