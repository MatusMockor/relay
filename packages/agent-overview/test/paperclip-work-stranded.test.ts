import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import type { BoardIssue, BoardRun } from './support/paperclip-board/board-types';
import { ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { card, run } from './support/paperclip-work';
import { PaperclipWorkWorld, refOf } from './support/paperclip-work-world';
import { NOW, readSource, RECENT } from './support/reading';

let world: PaperclipWorkWorld;

const strandedTask = () => {
  const issue = world.board.addIssue({ status: 'in_progress' });
  const failed = world.board.addRun(issue.id, { status: 'failed' });
  world.board.strand(failed);
  return { issue, failed };
};

const retry = (issue: BoardIssue, retryKey: string) =>
  world.source.retry({ ref: refOf(issue), retryKey, requestKey: randomUUID() }, world.signal);

const wakes = () => world.stub.tasks.bodies.filter(({ call }) => call.endsWith('/wakeup'));

const listed = async (issue: BoardIssue, { id, status }: BoardRun) => {
  const { stub } = world;
  stub.finished = [{ ...run(1, status, { issueId: issue.id, finishedAt: RECENT }), id }];
  stub.issueStatuses.set(issue.id, issue.status);
  stub.blockerAttention = issue.blockerAttention;
  stub.cards = ['blocker_attention', 'recovery_action', 'failed_run'].map((sourceKind) =>
    card(sourceKind, { sourceKind, relatedIssue: { id: issue.id, title: issue.title } }),
  );
  const connection = { kind: 'direct', baseUrl: stub.url } as const;
  const config = { connection, webUrl: null };
  const source = new PaperclipAgentSource({ config, now: () => NOW });
  return (await readSource(source)).runs.map(({ state }) => state);
};

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

describe('a Paperclip task blocked only because its last run failed', () => {
  it('can be tried again exactly once, also on a double click', async () => {
    const { issue, failed } = strandedTask();
    expect((await world.detail(issue)).retry).toEqual({ key: failed.id, label: 'Skúsiť znova' });
    const answers = await Promise.all([retry(issue, failed.id), retry(issue, failed.id)]);
    expect(answers.map(({ status }) => status)).toEqual(['done', 'done']);
    expect(world.board.runs.filter(({ retryOfRunId }) => retryOfRunId === failed.id)).toMatchObject(
      [{ agentId: ROBIN_ID }],
    );
  });

  it('is one failed row in the list and a failed detail', async () => {
    const { issue, failed } = strandedTask();
    expect(await listed(issue, failed)).toEqual(['failed']);
    expect((await world.detail(issue)).state).toBe('failed');
  });

  it.each<[string, (issue: BoardIssue, failed: BoardRun) => void]>([
    [
      'Paperclip names no reason',
      (issue) => {
        issue.activeRecoveryAction = null;
      },
    ],
    [
      'Paperclip names another reason',
      (issue) => {
        issue.activeRecoveryAction = {
          ...issue.activeRecoveryAction,
          ownerType: 'board',
          status: 'active',
          cause: 'deliberate_wait_without_target',
        };
      },
    ],
    [
      'the reason belongs to an older run',
      ({ id }) => world.board.addRun(id, { status: 'failed' }),
    ],
    [
      'it waits for another task',
      (issue) => {
        issue.blockerAttention = {
          state: 'needs_attention',
          blockingTreeLive: false,
          unresolvedBlockerCount: 1,
        };
      },
    ],
    [
      'the server does not say whether it waits for another task',
      (issue) => {
        issue.blockerAttention = { state: 'needs_attention', blockingTreeLive: false };
      },
    ],
    [
      'somebody has to unblock it',
      (issue) => {
        issue.unblockDescriptor = {
          owner: { type: 'user', agentId: null, userId: 'owner' },
          action: 'Doplň prístup',
        };
      },
    ],
    [
      'the server does not say whether somebody has to unblock it',
      (issue) => {
        delete issue.unblockDescriptor;
      },
    ],
    [
      'Paperclip holds its run',
      (issue, failed) => {
        const recovery = issue.activeRecoveryAction;
        world.board.hold(failed);
        issue.activeRecoveryAction = recovery ?? null;
      },
    ],
    [
      'a request is open',
      ({ id }) => world.board.addInteraction(id, 'request_confirmation', { prompt: 'Áno?' }),
    ],
    ['a decision is open', ({ id }) => world.board.addDecision(id)],
    ['its tree is paused', ({ id }) => world.board.pausedTrees.add(id)],
  ])('is neither offered nor sent when %s', async (_reason, change) => {
    const { issue, failed } = strandedTask();
    const shown = (await world.detail(issue)).retry;
    expect(shown?.key).toBe(failed.id);
    change(issue, failed);
    await expect(retry(issue, failed.id)).rejects.toMatchObject({ reason: 'changed' });
    expect(wakes()).toEqual([]);
    expect((await world.detail(issue)).retry).toBeNull();
  });
});
