import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BoardIssue } from './support/paperclip-board/board-types';
import { ALEX_ID, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { PaperclipWorkWorld, refOf } from './support/paperclip-work-world';

let world: PaperclipWorkWorld;

const retry = (issue: BoardIssue, retryKey: string, requestKey: string = randomUUID()) =>
  world.source.retry({ ref: refOf(issue), retryKey, requestKey }, world.signal);

const failedTask = () => {
  const issue = world.board.addIssue();
  return { issue, failed: world.board.addRun(issue.id, { status: 'failed' }) };
};

const wake = { method: 'POST', path: /wakeup$/ };

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

describe('another attempt at a failed Paperclip run', () => {
  it('is one exact request for the shown run', async () => {
    const { issue, failed } = failedTask();
    const { retry: offered } = await world.detail(issue);
    expect(offered).toEqual({ key: failed.id, label: 'Skúsiť znova' });
    expect(await retry(issue, offered?.key ?? '')).toEqual({ status: 'done', value: null });
    expect(world.stub.tasks.bodies).toEqual([
      {
        call: `POST /api/agents/${ROBIN_ID}/wakeup`,
        json: {
          source: 'on_demand',
          triggerDetail: 'manual',
          reason: 'retry_failed_run',
          failedRunId: failed.id,
        },
      },
    ]);
    expect(await world.detail(issue)).toMatchObject({
      state: 'working',
      workingRuns: 1,
      retry: null,
    });
  });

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

  it('recognises an attempt whose answer was lost', async () => {
    const { issue, failed } = failedTask();
    world.stub.tasks.loseNext({ ...wake, isProcessed: true });
    expect(await retry(issue, failed.id)).toEqual({ status: 'done', value: null });
    expect(world.board.runs).toHaveLength(2);
  });

  it('joins an attempt that another request started a moment earlier', async () => {
    const { issue, failed } = failedTask();
    world.stub.tasks.meanwhile(wake, () => {
      world.board.addRun(issue.id, { status: 'queued', retryOfRunId: failed.id });
    });
    expect(await retry(issue, failed.id)).toEqual({ status: 'done', value: null });
    expect(world.board.runs).toHaveLength(2);
  });

  it('stays uncertain without an answer and never repeats by itself', async () => {
    const { issue, failed } = failedTask();
    const requestKey = randomUUID();
    world.stub.tasks.loseNext({ ...wake, isProcessed: false });
    expect(await retry(issue, failed.id, requestKey)).toMatchObject({ status: 'uncertain' });
    expect(world.writes).toHaveLength(1);
    world.board.addRun(issue.id, { status: 'queued', retryOfRunId: failed.id });
    expect(await retry(issue, failed.id, requestKey)).toEqual({ status: 'done', value: null });
    expect(world.writes).toHaveLength(1);
  });

  it('says that Paperclip holds the task when it refuses the attempt', async () => {
    const { issue, failed } = failedTask();
    world.stub.tasks.meanwhile(wake, () => {
      world.board.hold(failed);
    });
    await expect(retry(issue, failed.id)).rejects.toMatchObject({
      reason: 'refused',
      message: expect.stringMatching(/over v Paperclipe/) as string,
    });
  });

  it('stays uncertain when the server skips the attempt without a reason', async () => {
    const { issue, failed } = failedTask();
    world.board.skipsWakes = 'wakeup_skipped';
    expect(await retry(issue, failed.id)).toMatchObject({
      status: 'uncertain',
      message: expect.stringMatching(/nie je isté/) as string,
    });
  });

  it('sends and offers nothing more while the fate of the attempt is unknown', async () => {
    const { issue, failed } = failedTask();
    world.board.skipsWakes = 'wakeup_skipped';
    const requestKey = randomUUID();
    const unknown = {
      status: 'uncertain',
      message: expect.stringMatching(/nie je isté/) as string,
    };
    expect(await retry(issue, failed.id, requestKey)).toMatchObject(unknown);
    world.board.skipsWakes = null;
    expect((await world.detail(issue)).retry).toBeNull();
    expect(await retry(issue, failed.id, requestKey)).toMatchObject(unknown);
    expect(await retry(issue, failed.id)).toMatchObject(unknown);
    expect(world.writes).toHaveLength(1);
    const late = world.board.addRun(issue.id, { status: 'failed', retryOfRunId: failed.id });
    expect((await world.detail(issue)).retry?.key).toBe(late.id);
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

  it('does not take an unrelated run for the new attempt', async () => {
    const { issue, failed } = failedTask();
    world.stub.tasks.meanwhile(wake, () => {
      world.board.addRun(issue.id, { status: 'queued' });
    });
    expect(await retry(issue, failed.id)).toMatchObject({
      status: 'uncertain',
      message: expect.stringMatching(/inému behu/) as string,
    });
  });

  it('offers nothing more after the server put the attempt off', async () => {
    const { issue, failed } = failedTask();
    const other = { agentId: ALEX_ID, status: 'running' };
    world.stub.tasks.meanwhile(wake, () => {
      world.board.addRun(issue.id, other);
    });
    const requestKey = randomUUID();
    expect(await retry(issue, failed.id, requestKey)).toMatchObject({
      status: 'uncertain',
      message: expect.stringMatching(/odložil/) as string,
    });
    expect((await world.detail(issue)).retry).toBeNull();
    world.board.runs
      .filter(({ status }) => status === 'running')
      .forEach((run) => {
        world.board.endRun(run, 'succeeded');
      });
    expect((await world.detail(issue)).retry).toBeNull();
    await expect(retry(issue, failed.id, requestKey)).rejects.toMatchObject({ reason: 'changed' });
    expect(world.writes).toHaveLength(1);
  });

  it.each(['failed', 'cancelled'])('does not call a lost attempt that %s done', async (status) => {
    const { issue, failed } = failedTask();
    world.stub.tasks.loseNext({
      ...wake,
      isProcessed: false,
      meanwhile: () => {
        world.board.addRun(issue.id, { status, retryOfRunId: failed.id });
      },
    });
    const requestKey = randomUUID();
    const ended = { reason: 'changed', message: expect.stringMatching(/skončil/) as string };
    await expect(retry(issue, failed.id, requestKey)).rejects.toMatchObject(ended);
    await expect(retry(issue, failed.id, requestKey)).rejects.toMatchObject(ended);
    expect(world.writes).toHaveLength(1);
  });

  it('explains a refusal in plain words', async () => {
    const { issue, failed } = failedTask();
    world.stub.tasks.meanwhile(wake, () => {
      issue.assigneeAgentId = ALEX_ID;
    });
    await expect(retry(issue, failed.id)).rejects.toMatchObject({
      reason: 'refused',
      message: 'Úlohu má medzitým iný agent.',
    });
  });

  it('does not take an older attempt that already ended for a new one', async () => {
    const { issue, failed } = failedTask();
    world.stub.tasks.meanwhile(wake, () => {
      world.board.addRun(issue.id, { status: 'failed', retryOfRunId: failed.id });
    });
    await expect(retry(issue, failed.id)).rejects.toMatchObject({ reason: 'changed' });
  });
});
