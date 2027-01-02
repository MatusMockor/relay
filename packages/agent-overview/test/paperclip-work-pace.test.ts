import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connectPaperclip } from '../src/paperclip/paperclip-connector';
import { PaperclipWorkHttp } from '../src/paperclip/work/paperclip-work-http';
import { PaperclipWorkReads } from '../src/paperclip/work/paperclip-work-reads';
import { ReplyCache } from '../src/paperclip/work/reply-cache';
import { TaskReader } from '../src/paperclip/work/task-reader';
import { DEFAULT_WORK_PACE } from '../src/paperclip/work/work-pace';
import type { BoardIssue } from './support/paperclip-board/board-types';
import { ME, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { PaperclipWorkWorld } from './support/paperclip-work-world';

const MINUTE_MS = 60_000;

let world: PaperclipWorkWorld;
let time: number;

const readerOf = (issue: BoardIssue): TaskReader => {
  const link = connectPaperclip({ kind: 'direct', baseUrl: world.stub.url });
  const http = new PaperclipWorkHttp(link.transport, link.origin);
  const reads = new PaperclipWorkReads(http, world.signal, new ReplyCache());
  return new TaskReader(reads, issue.id, {
    completeMs: DEFAULT_WORK_PACE.completeMs,
    now: () => time,
  });
};

const readFor = async (reader: TaskReader, durationMs: number, paceMs: number): Promise<void> => {
  const end = time + durationMs;
  while (time < end) {
    time += paceMs;
    await reader.read();
  }
};

const asked = (resource: string): number =>
  world.stub.requests.filter((request) => request.endsWith(resource)).length;

const requestsPerMinute = async (reader: TaskReader, paceMs: number): Promise<number> => {
  const minutes = 10;
  const before = world.stub.requests.length;
  await readFor(reader, minutes * MINUTE_MS, paceMs);
  return Math.round((world.stub.requests.length - before) / minutes);
};

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
  time = 0;
});

afterEach(async () => {
  await world.close();
});

describe('the number of reads of an opened Paperclip task', () => {
  it('asks a quiet task for little', async () => {
    const issue = world.board.addIssue();
    world.board.addDocument(issue.id);
    const reader = readerOf(issue);
    await reader.read();
    const perMinute = await requestsPerMinute(reader, DEFAULT_WORK_PACE.idleMs);
    expect(perMinute).toBeLessThanOrEqual(36);
    expect(asked('/interactions')).toBeGreaterThan(70);
    expect(asked('/documents')).toBe(1);
  });

  it('follows decisions and runs of a working agent at the full pace', async () => {
    const issue = world.board.addIssue();
    world.board.addRun(issue.id, { status: 'running' });
    const reader = readerOf(issue);
    await reader.read();
    const perMinute = await requestsPerMinute(reader, DEFAULT_WORK_PACE.workingMs);
    expect(perMinute).toBeLessThanOrEqual(102);
    expect(asked('/live-runs')).toBeGreaterThanOrEqual(240);
    expect(asked('/interactions')).toBeGreaterThanOrEqual(240);
  });

  it('asks about a paused tree only for a task that could be tried again', async () => {
    const issue = world.board.addIssue();
    world.board.addRun(issue.id);
    await readFor(readerOf(issue), MINUTE_MS, DEFAULT_WORK_PACE.idleMs);
    expect(asked('/tree-control/state')).toBe(0);
    world.board.addRun(issue.id, { status: 'failed' });
    await readFor(readerOf(issue), MINUTE_MS, DEFAULT_WORK_PACE.idleMs);
    expect(asked('/tree-control/state')).toBeLessThanOrEqual(2);
  });

  it('notices a new decision of a quiet task within half a minute', async () => {
    const issue = world.board.addIssue();
    const reader = readerOf(issue);
    await reader.read();
    world.board.addDecision(issue.id);
    await readFor(reader, 32_000, DEFAULT_WORK_PACE.idleMs);
    expect((await reader.read()).decisions.open).toHaveLength(1);
  });

  it('keeps a new decision also when the rest of that reading failed', async () => {
    const issue = world.board.addIssue();
    const reader = readerOf(issue);
    await reader.read();
    world.board.addDecision(issue.id);
    time += MINUTE_MS / 2;
    world.stub.tasks.loseNext({ method: 'GET', path: /\/comments/, isProcessed: false });
    await expect(reader.read()).rejects.toThrow();
    time += DEFAULT_WORK_PACE.idleMs;
    expect((await reader.read()).decisions.open).toHaveLength(1);
  });

  it('notices a loose file of the owner within a minute', async () => {
    const issue = world.board.addIssue();
    const reader = readerOf(issue);
    await reader.read();
    world.board.addFile(issue.id, { createdByUserId: ME });
    await readFor(reader, 30_000, DEFAULT_WORK_PACE.idleMs);
    expect((await reader.read()).attachments).toEqual([]);
    await readFor(reader, 30_000, DEFAULT_WORK_PACE.idleMs);
    expect((await reader.read()).attachments).toHaveLength(1);
  });

  it('notices a new run of a quiet task with the next look', async () => {
    const issue = world.board.addIssue({ assigneeAgentId: null });
    const reader = readerOf(issue);
    await readFor(reader, MINUTE_MS, DEFAULT_WORK_PACE.idleMs);
    world.board.addRun(issue.id, { agentId: ROBIN_ID, status: 'queued' });
    expect((await reader.read()).liveRuns).toHaveLength(1);
  });
});
