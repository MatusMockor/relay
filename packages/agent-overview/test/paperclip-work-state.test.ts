import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import type { BoardIssue } from './support/paperclip-board/board-types';
import { run } from './support/paperclip-work';
import { PaperclipWorkWorld } from './support/paperclip-work-world';
import { NOW, readSource, RECENT } from './support/reading';

let world: PaperclipWorkWorld;

const listedState = async (issue: BoardIssue, status: string) => {
  const { stub } = world;
  stub.finished = [run(1, status, { issueId: issue.id, finishedAt: RECENT })];
  stub.issueStatuses.set(issue.id, issue.status);
  const connection = { kind: 'direct', baseUrl: stub.url } as const;
  const source = new PaperclipAgentSource({
    config: { connection, webUrl: null },
    now: () => NOW,
  });
  return (await readSource(source)).runs.map(({ state }) => state);
};

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

describe('the state of an opened Paperclip task', () => {
  it.each([
    ['succeeded', 'done'],
    ['cancelled', 'done'],
    ['interrupted', 'done'],
    ['failed', 'failed'],
    ['timed_out', 'failed'],
    ['scheduled_retry', 'working'],
  ])('matches the list after a run that ended as %s', async (status, state) => {
    const issue = world.board.addIssue({ status: 'in_progress' });
    world.board.addRun(issue.id, { status });
    expect(await listedState(issue, status)).toEqual([state]);
    expect(await world.detail(issue)).toMatchObject({ state, working: false });
  });

  it('ignores a run of another task that only touched this one', async () => {
    const { board } = world;
    const issue = board.addIssue({ status: 'todo' });
    const other = board.addIssue();
    board.addRun(issue.id, { status: 'failed', contextIssueId: issue.id });
    board.addRun(issue.id, { status: 'succeeded', contextIssueId: other.id });
    expect((await world.detail(issue)).state).toBe('failed');
  });
});
