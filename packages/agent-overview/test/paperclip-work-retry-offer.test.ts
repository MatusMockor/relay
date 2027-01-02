import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BoardIssue } from './support/paperclip-board/board-types';
import { ALEX_ID, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { PaperclipWorkWorld, refOf } from './support/paperclip-work-world';

let world: PaperclipWorkWorld;

const retry = (issue: BoardIssue, retryKey: string) =>
  world.source.retry({ ref: refOf(issue), retryKey, requestKey: randomUUID() }, world.signal);

const failedTask = () => {
  const issue = world.board.addIssue();
  return { issue, failed: world.board.addRun(issue.id, { status: 'failed' }) };
};

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

describe('when a failed Paperclip run can be tried again', () => {
  it.each<[string, (issue: BoardIssue) => void]>([
    ['the last run succeeded', ({ id }) => world.board.addRun(id)],
    ['work already continues', ({ id }) => world.board.addRun(id, { status: 'running' })],
    [
      'the task is closed',
      (issue) => {
        issue.status = 'done';
      },
    ],
    [
      'another agent has the task',
      (issue) => {
        issue.assigneeAgentId = ALEX_ID;
      },
    ],
    [
      'the agent is paused',
      () => {
        world.board.agents = [{ id: ROBIN_ID, name: 'Robin', status: 'paused' }];
      },
    ],
    [
      'the owner has to decide first',
      ({ id }) => world.board.addInteraction(id, 'request_confirmation', { prompt: 'Áno?' }),
    ],
    [
      'a request to change an approval is open',
      ({ id }) => world.board.addApproval(id, { status: 'revision_requested' }),
    ],
    [
      'Paperclip holds the task',
      ({ id }) => {
        world.board.hold(world.board.addRun(id, { status: 'failed' }));
      },
    ],
    [
      'the task is blocked',
      (issue) => {
        issue.status = 'blocked';
      },
    ],
    [
      'the server still cleans up',
      ({ id }) =>
        world.board.addRun(id, {
          status: 'failed',
          errorCode: 'native_session_cleanup_quarantined',
        }),
    ],
  ])('is not offered when %s', async (_reason, change) => {
    const { issue } = failedTask();
    change(issue);
    expect((await world.detail(issue)).retry).toBeNull();
  });

  it('sends nothing when the shown failure is no longer the last one', async () => {
    const { issue, failed } = failedTask();
    world.board.addRun(issue.id, { status: 'timed_out' });
    await expect(retry(issue, failed.id)).rejects.toMatchObject({ reason: 'changed' });
    expect(world.writes).toEqual([]);
  });

  it.each<[string, (issue: BoardIssue) => void]>([
    ['an approval', ({ id }) => world.board.addApproval(id)],
    [
      'a question',
      ({ id }) => world.board.addInteraction(id, 'request_confirmation', { prompt: 'Áno?' }),
    ],
  ])('sends nothing when %s appeared after the offer', async (_request, change) => {
    const { issue } = failedTask();
    const { retry: offered } = await world.detail(issue);
    change(issue);
    await expect(retry(issue, offered?.key ?? '')).rejects.toMatchObject({ reason: 'changed' });
    expect(world.writes).toEqual([]);
  });

  it('is never offered for a run that only touched the task', async () => {
    const issue = world.board.addIssue();
    const foreign = world.board.addRun(issue.id, { status: 'failed', contextIssueId: null });
    expect(await world.detail(issue)).toMatchObject({ retry: null, state: 'working' });
    await expect(retry(issue, foreign.id)).rejects.toMatchObject({ reason: 'changed' });

    const own = world.board.addRun(issue.id, { status: 'failed' });
    world.board.addRun(issue.id, { status: 'failed', contextIssueId: null });
    expect((await world.detail(issue)).retry?.key).toBe(own.id);
    expect(world.writes).toEqual([]);
  });

  it('waits for an open decision of the task, also one that appeared after the offer', async () => {
    const { issue, failed } = failedTask();
    world.board.addDecision(world.board.addIssue().id);
    world.board.addDecision(issue.id, { status: 'decided' });
    expect((await world.detail(issue)).retry?.key).toBe(failed.id);

    const decision = world.board.addDecision(issue.id);
    await expect(retry(issue, failed.id)).rejects.toMatchObject({ reason: 'changed' });
    expect(await world.detail(issue)).toMatchObject({
      state: 'needsMe',
      retry: null,
      requests: [{ kind: 'elsewhere', id: `decision:${decision.id}`, text: decision.title }],
    });
    expect(world.writes).toEqual([]);
  });

  it('is not offered when there are more open decisions than Paperclip lists', async () => {
    const { issue } = failedTask();
    const other = world.board.addIssue();
    Array.from({ length: 100 }).forEach(() => world.board.addDecision(other.id));
    expect(await world.detail(issue)).toMatchObject({ state: 'failed', retry: null });
  });

  it('is neither offered nor sent while the tree of tasks is paused', async () => {
    const { issue, failed } = failedTask();
    expect((await world.detail(issue)).retry?.key).toBe(failed.id);
    world.board.pausedTrees.add(issue.id);
    await expect(retry(issue, failed.id)).rejects.toMatchObject({ reason: 'changed' });
    expect(world.writes).toEqual([]);

    const paused = await world.detail(issue);
    expect(paused).toMatchObject({ state: 'failed', retry: null });
    expect(paused.entries.at(-1)).toMatchObject({ label: 'Pozastavené v Paperclipe' });
    world.board.pausedTrees.clear();
    expect((await world.detail(issue)).retry?.key).toBe(failed.id);
  });
});
