import { describe, expect, it } from 'vitest';
import {
  AgentRunSchema,
  type AgentWorkEntry,
  AgentWorkFileSchema,
  agentWorkKeyOf,
  type AgentWorkRef,
  AgentWorkRequestSchema,
  MAX_AGENT_WORK_FILE_BYTES,
  withAgentWorkEntry,
} from '../src/domain';
import { ipcInvokeChannels } from '../src/ipc';

const REF: AgentWorkRef = { source: 'hermes', profile: 'default', sessionId: 's-1' };
const KEY = '33333333-3333-4333-8333-333333333333';
const step = (id: string, label: string): AgentWorkEntry => ({
  kind: 'step',
  id,
  label,
  at: null,
  detail: null,
  state: 'done',
});

describe('agent work contracts', () => {
  it('reads a run of an older version as a run without work', () => {
    const run = {
      source: 't3',
      id: 'a',
      title: 'A',
      state: 'done',
      project: null,
      machine: null,
      url: null,
      updatedAt: '2026-12-29T10:00:00.000Z',
      detail: null,
    };

    expect(AgentRunSchema.parse(run).work).toBeNull();
  });

  it('tells apart profiles and sessions that contain the separator', () => {
    const keys = [
      agentWorkKeyOf({ ...REF, profile: 'a/b', sessionId: 'c' }),
      agentWorkKeyOf({ ...REF, profile: 'a', sessionId: 'b/c' }),
    ];

    expect(new Set(keys).size).toBe(2);
  });

  it('reads a question without the number of answers as a question with one answer', () => {
    const question = { kind: 'question', id: 'q', text: 'Farba?', options: [], allowsText: true };
    expect(AgentWorkRequestSchema.parse(question)).toEqual({ ...question, multiple: false });
  });

  it('reads a file as one that can be opened unless the source says otherwise', () => {
    const file = { id: 'f', name: 'cenník.pdf', size: 4, mimeType: null };
    expect(AgentWorkFileSchema.parse(file)).toEqual({ ...file, canOpen: true });
    expect(AgentWorkFileSchema.parse({ ...file, canOpen: false }).canOpen).toBe(false);
  });

  it('needs what was shown to reply, to stop and to resume', () => {
    const { input: reply } = ipcInvokeChannels['local.agentWork.reply'];
    const { input: stop } = ipcInvokeChannels['local.agentWork.stop'];
    const { input: resume } = ipcInvokeChannels['local.agentWork.resumeAgent'];
    const message = { ref: REF, requestKey: KEY, text: 'a', files: [] };
    const incomplete = [
      reply.safeParse({ ...message, replyKey: 'open' }),
      reply.safeParse({ ...message, sourceKey: 'source-1' }),
      stop.safeParse({ ref: REF }),
      resume.safeParse({ ref: REF, sourceKey: 'source-1' }),
      resume.safeParse({ ref: REF, agentId: 'agent-1' }),
    ];
    expect(incomplete.map(({ success }) => success)).toEqual([false, false, false, false, false]);
    expect(stop.safeParse({ ref: REF, stopKey: 'run-1' }).success).toBe(true);
    expect(resume.safeParse({ ref: REF, sourceKey: 'source-1', agentId: 'agent-1' }).success).toBe(
      true,
    );
  });

  it('accepts a reply with a text or a file and refuses an empty one', () => {
    const { input } = ipcInvokeChannels['local.agentWork.reply'];
    const file = { name: 'a.txt', mimeType: 'text/plain', bytes: new Uint8Array(1) };
    const reply = {
      ref: REF,
      sourceKey: 'source-1',
      replyKey: 'open',
      requestKey: KEY,
      text: ' ',
      files: [],
    };

    expect(input.safeParse(reply).success).toBe(false);
    expect(input.safeParse({ ...reply, text: 'Ahoj' }).success).toBe(true);
    expect(input.safeParse({ ...reply, files: [file] }).success).toBe(true);
  });

  it('limits the number and the size of the files', () => {
    const { input } = ipcInvokeChannels['local.agentWork.reply'];
    const file = (size: number) => ({
      name: 'a.bin',
      mimeType: 'application/octet-stream',
      bytes: new Uint8Array(size),
    });
    const withFiles = (files: unknown[]) =>
      input.safeParse({
        ref: REF,
        sourceKey: 'source-1',
        replyKey: 'open',
        requestKey: KEY,
        text: 'Ahoj',
        files,
      }).success;

    expect(withFiles(Array.from({ length: 5 }, () => file(1)))).toBe(true);
    expect(withFiles(Array.from({ length: 6 }, () => file(1)))).toBe(false);
    expect(withFiles([file(MAX_AGENT_WORK_FILE_BYTES)])).toBe(true);
    expect(withFiles([file(MAX_AGENT_WORK_FILE_BYTES + 1)])).toBe(false);
  });

  it('needs a reason to return a task and a known kind of decision', () => {
    const { input } = ipcInvokeChannels['local.agentWork.decide'];
    const accepts = (decision: unknown) =>
      input.safeParse({ ref: REF, requestId: 'r', requestKey: KEY, decision }).success;

    expect(accepts({ kind: 'return', note: '  ' })).toBe(false);
    expect(accepts({ kind: 'return', note: 'Doplň ceny.' })).toBe(true);
    expect(accepts({ kind: 'allowAlways' })).toBe(false);
  });

  it('replaces an entry in its place and adds a new one to the end', () => {
    const entries = [step('a', 'A'), step('b', 'B')];

    expect(withAgentWorkEntry(entries, step('a', 'A2'))).toEqual([step('a', 'A2'), step('b', 'B')]);
    expect(withAgentWorkEntry(entries, step('c', 'C')).map(({ id }) => id)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });
});
