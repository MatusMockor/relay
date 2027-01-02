import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import type { BoardIssue, BoardRun } from './support/paperclip-board/board-types';
import { card, run } from './support/paperclip-work';
import { PaperclipWorkWorld, refOf } from './support/paperclip-work-world';
import { NOW, readSource, RECENT } from './support/reading';

let world: PaperclipWorkWorld;

const listed = async (issue: BoardIssue, { status }: BoardRun, cards: readonly unknown[] = []) => {
  const { stub } = world;
  stub.finished = [run(1, status, { issueId: issue.id, finishedAt: RECENT })];
  stub.issueStatuses.set(issue.id, issue.status);
  stub.blockerAttention = issue.blockerAttention;
  stub.cards = [...cards];
  const connection = { kind: 'direct', baseUrl: stub.url } as const;
  const source = new PaperclipAgentSource({
    config: { connection, webUrl: null },
    now: () => NOW,
  });
  return (await readSource(source)).runs.map(({ state, ending }) => ({ state, ending }));
};

const cardOf = (sourceKind: string, { id, title }: BoardIssue) =>
  card(sourceKind, { sourceKind, relatedIssue: { id, title } });

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

describe('the state of an opened Paperclip task', () => {
  it.each([
    ['succeeded', 'done', 'finished'],
    ['cancelled', 'done', 'stopped'],
    ['interrupted', 'done', 'interrupted'],
    ['failed', 'failed', null],
    ['timed_out', 'failed', null],
    ['scheduled_retry', 'working', null],
  ])('matches the list after a run that ended as %s', async (status, state, ending) => {
    const issue = world.board.addIssue({ status: 'in_progress' });
    const last = world.board.addRun(issue.id, { status });
    expect(await listed(issue, last)).toEqual([{ state, ending }]);
    expect(await world.detail(issue)).toMatchObject({ state, ending, working: false });
  });

  it.each([
    ['cancelled', 'done', 'stopped'],
    ['failed', 'failed', null],
    ['succeeded', 'needsMe', null],
  ])('matches the list while Paperclip holds a %s run', async (status, state, ending) => {
    const issue = world.board.addIssue({ status: 'in_progress' });
    const last = world.board.addRun(issue.id, { status });
    world.board.hold(last);
    const expected = { state, ending };
    expect(await listed(issue, last, [cardOf('recovery_action', issue)])).toEqual([expected]);
    expect(await world.detail(issue)).toMatchObject(expected);

    world.board.settleHold(issue);
    expect(await listed(issue, last, [cardOf('blocker_attention', issue)])).toEqual([expected]);
    expect(await world.detail(issue)).toMatchObject(expected);
  });

  it.each([
    ['nobody moves it on', undefined, { state: 'needsMe', ending: null }],
    [
      'another task moves it on',
      { state: 'covered', blockingTreeLive: true },
      { state: 'done', ending: 'finished' },
    ],
  ])('matches the list of a blocked task when %s', async (_case, blockerAttention, expected) => {
    const issue = world.board.addIssue({
      status: 'blocked',
      ...(blockerAttention ? { blockerAttention } : {}),
    });
    const last = world.board.addRun(issue.id);
    expect(await listed(issue, last)).toEqual([expected]);
    expect(await world.detail(issue)).toMatchObject(expected);
  });

  it('ignores a run of another task that only touched this one', async () => {
    const { board } = world;
    const issue = board.addIssue({ status: 'todo' });
    const other = board.addIssue();
    board.addRun(issue.id, { status: 'failed', contextIssueId: issue.id });
    board.addRun(issue.id, { status: 'succeeded', contextIssueId: other.id });
    expect((await world.detail(issue)).state).toBe('failed');
  });

  it('follows the run that ended last when two overlapped', async () => {
    const { board } = world;
    const issue = board.addIssue();
    board.addRun(issue.id, { status: 'failed', finishedAt: '2026-01-02T12:00:00.000Z' });
    board.addRun(issue.id, { status: 'succeeded', finishedAt: '2026-01-02T11:00:00.000Z' });
    expect((await world.detail(issue)).state).toBe('failed');
  });

  it('ignores a run Paperclip refused before it started', async () => {
    const { board } = world;
    const issue = board.addIssue();
    board.addRun(issue.id, { status: 'failed' });
    board.addRun(issue.id, {
      status: 'cancelled',
      startedAt: null,
      errorCode: 'execution_reconciliation_required',
    });
    expect((await world.detail(issue)).state).toBe('failed');
  });
});

describe('a task Paperclip holds', () => {
  const recovery = { kind: 'step', label: 'Obnov v Paperclipe', state: 'failed' };

  it('says where to recover it and that a message alone may not start it', async () => {
    const issue = world.board.addIssue();
    world.board.hold(world.board.addRun(issue.id, { status: 'failed' }));
    const { entries, retry, reply, replyNotice } = await world.detail(issue);
    expect(entries.at(-1)).toMatchObject(recovery);
    expect(retry).toBeNull();
    expect(reply).toEqual({ allowed: true });
    expect(replyNotice).toMatch(/uloží.*obnovíš v Paperclipe/);
  });

  it('does not send the owner away when a message continues the work', async () => {
    const issue = world.board.addIssue();
    world.board.hold(world.board.addRun(issue.id, { status: 'cancelled' }), { canContinue: true });
    const { entries, replyNotice } = await world.detail(issue);
    expect(entries.at(-1)).not.toMatchObject(recovery);
    expect(replyNotice).toBeNull();
  });

  it('does not send a message written under a warning that no longer holds', async () => {
    const issue = world.board.addIssue();
    world.board.hold(world.board.addRun(issue.id, { status: 'failed' }));
    const { replyKey, replyNotice } = await world.detail(issue);
    expect(replyNotice).toMatch(/obnovíš v Paperclipe/);

    issue.executionBlocker = null;
    const after = await world.detail(issue);
    expect(after.replyNotice).toBeNull();
    const reply = { ref: refOf(issue), text: 'Pokračuj', files: [], requestKey: randomUUID() };
    await expect(world.source.reply({ ...reply, replyKey }, world.signal)).rejects.toMatchObject({
      reason: 'changed',
    });
    expect(world.writes).toEqual([]);
  });
});
