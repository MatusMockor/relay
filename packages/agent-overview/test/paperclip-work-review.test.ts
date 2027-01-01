import { randomUUID } from 'node:crypto';
import type { AgentWorkDecision } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BoardIssue, BoardStage } from './support/paperclip-board/board-types';
import { ALEX_ID, ME, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { PaperclipWorkWorld, refOf } from './support/paperclip-work-world';

let world: PaperclipWorkWorld;

const MINE = { status: 'in_review', assigneeAgentId: null, assigneeUserId: ME };

const stage = (participant: BoardStage['currentParticipant']): BoardStage => ({
  status: 'pending',
  currentStageId: 'stage-1',
  currentParticipant: participant,
  returnAssignee: { type: 'agent', agentId: ROBIN_ID, userId: null },
});

const decide = (
  issue: BoardIssue,
  requestId: string,
  decision: AgentWorkDecision,
  requestKey: string = randomUUID(),
) => world.source.decide({ ref: refOf(issue), requestId, decision, requestKey }, world.signal);

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

describe('reviewing a Paperclip task', () => {
  it('approves like the web: the task is done', async () => {
    const issue = world.board.addIssue(MINE);
    world.board.addRun(issue.id);
    const requestId = await world.request(issue, 'review');
    expect(await decide(issue, requestId, { kind: 'approve' })).toMatchObject({ status: 'done' });
    expect(issue.status).toBe('done');
    expect(world.stub.tasks.bodies.map(({ json }) => json)).toEqual([{ status: 'done' }]);
  });

  it('approves a review nobody holds through its own route', async () => {
    const issue = world.board.addIssue({ status: 'in_review' });
    const requestId = await world.request(issue, 'review');
    await decide(issue, requestId, { kind: 'approve', note: 'Super.' });
    expect(world.writes).toEqual([`POST /api/issues/${issue.id}/stalled-review-decision`]);
    expect(issue.status).toBe('done');
    expect(world.board.comments[0]?.body).toBe('Super.');
  });

  it('leaves a comment when the stage of the review requires one', async () => {
    const executionState = stage({ type: 'user', agentId: null, userId: ME });
    const issue = world.board.addIssue({ ...MINE, executionState });
    await decide(issue, await world.request(issue, 'review'), { kind: 'approve' });
    expect(issue.status).toBe('done');
    expect(world.board.comments[0]?.body).toBe('Schválené.');
  });

  it('returns the task with the note in one request', async () => {
    const issue = world.board.addIssue(MINE);
    world.board.addRun(issue.id);
    world.board.addComment(issue.id, 'Hotovo.');
    const requestKey = randomUUID();
    const requestId = await world.request(issue, 'review');
    await decide(issue, requestId, { kind: 'return', note: 'Chýbajú ceny.' }, requestKey);
    expect(world.stub.tasks.bodies.map(({ json }) => json)).toEqual([
      {
        status: 'todo',
        assigneeAgentId: ROBIN_ID,
        assigneeUserId: null,
        comment: 'Chýbajú ceny.',
        commentClientRequestId: requestKey,
      },
    ]);
    expect(issue).toMatchObject({ status: 'todo', assigneeAgentId: ROBIN_ID });
    expect(world.board.wakes).toEqual([{ agentId: ROBIN_ID, reason: 'issue_assigned' }]);
  });

  it('returns a staged review to the agent the stage remembers', async () => {
    const executionState = stage({ type: 'user', agentId: null, userId: ME });
    const issue = world.board.addIssue({ ...MINE, executionState });
    world.board.addComment(issue.id, 'Prešiel som to.', { authorAgentId: ALEX_ID });
    const detail = await world.detail(issue);
    expect(detail.agent?.name).toBe('Robin');
    expect(detail.reply).toMatchObject({ allowed: false });
    const requestId = await world.request(issue, 'review');
    await decide(issue, requestId, { kind: 'return', note: 'Chýbajú ceny.' });
    expect(issue).toMatchObject({
      status: 'in_progress',
      assigneeAgentId: ROBIN_ID,
      executionState: { status: 'changes_requested' },
    });
  });

  it('does not return a task when it is unclear to whom', async () => {
    const issue = world.board.addIssue(MINE);
    world.board.addRun(issue.id);
    world.board.addDocument(issue.id, { updatedByAgentId: ALEX_ID });
    const requestId = await world.request(issue, 'review');
    const returning = decide(issue, requestId, { kind: 'return', note: 'Chýbajú ceny.' });
    await expect(returning).rejects.toMatchObject({ reason: 'refused' });
    expect(world.writes).toEqual([]);
    expect(issue.status).toBe('in_review');
  });

  it('never returns a task to another agent than the one the review was shown with', async () => {
    const issue = world.board.addIssue(MINE);
    world.board.addRun(issue.id);
    const requestId = await world.request(issue, 'review');
    world.board.addRun(issue.id, { agentId: ALEX_ID });
    const returning = decide(issue, requestId, { kind: 'return', note: 'Chýbajú ceny.' });
    await expect(returning).rejects.toMatchObject({ reason: 'changed' });
    expect(world.writes).toEqual([]);
  });

  it('never decides a review that became one of another kind', async () => {
    const issue = world.board.addIssue(MINE);
    const requestId = await world.request(issue, 'review');
    issue.executionState = {
      ...stage({ type: 'user', agentId: null, userId: ME }),
      currentStageId: null,
      returnAssignee: null,
    };
    await expect(decide(issue, requestId, { kind: 'approve' })).rejects.toMatchObject({
      reason: 'changed',
    });
    expect(world.writes).toEqual([]);
  });

  it('never approves a stage that turned from a review into an approval', async () => {
    const issue = world.board.addIssue({
      ...MINE,
      executionPolicy: { stages: [{ id: 'stage-1', type: 'review' }] },
      executionState: stage({ type: 'user', agentId: null, userId: ME }),
    });
    const requestId = await world.request(issue, 'review');
    issue.executionPolicy = { stages: [{ id: 'stage-1', type: 'approval' }] };
    await expect(decide(issue, requestId, { kind: 'approve' })).rejects.toMatchObject({
      reason: 'changed',
    });
    expect(world.writes).toEqual([]);
  });

  it('keeps the review while its agent goes on working', async () => {
    const issue = world.board.addIssue(MINE);
    const run = world.board.addRun(issue.id, { status: 'running' });
    const requestId = await world.request(issue, 'review');
    run.status = 'succeeded';
    world.board.addRun(issue.id, { status: 'running' });
    expect(await world.request(issue, 'review')).toBe(requestId);
  });

  it('does not resume a paused agent when returning', async () => {
    world.board.agents = [{ id: ROBIN_ID, name: 'Robin', status: 'paused' }];
    const issue = world.board.addIssue(MINE);
    world.board.addRun(issue.id);
    const requestId = await world.request(issue, 'review');
    await decide(issue, requestId, { kind: 'return', note: 'Chýbajú ceny.' });
    expect(world.board.agents[0]?.status).toBe('paused');
    expect(issue.assigneeAgentId).toBe(ROBIN_ID);
  });

  it('tells the owner which comment an approval adds', async () => {
    const plain = world.board.addIssue(MINE);
    const staged = world.board.addIssue({
      ...MINE,
      executionState: stage({ type: 'user', agentId: null, userId: ME }),
    });
    expect((await world.detail(plain)).requests).toEqual([
      { kind: 'review', id: expect.any(String) as string },
    ]);
    expect((await world.detail(staged)).requests).toMatchObject([
      { kind: 'review', note: 'Pri schválení sa k úlohe pridá tvoj komentár „Schválené.“' },
    ]);
  });

  it('never approves over an older message that was rewritten', async () => {
    const issue = world.board.addIssue(MINE);
    world.board.addRun(issue.id);
    const older = world.board.addComment(issue.id, 'Cena je 100 eur.');
    world.board.addComment(issue.id, 'Hotovo.');
    const requestId = await world.request(issue, 'review');
    Object.assign(older, { body: 'Cena je 900 eur.', updatedAt: world.board.now() });
    await expect(decide(issue, requestId, { kind: 'approve' })).rejects.toMatchObject({
      reason: 'changed',
    });
    expect(world.writes).toEqual([]);
  });

  it.each([
    ['a new message', (issue: BoardIssue) => world.board.addComment(issue.id, 'Ešte oprava.')],
    ['a new document', (issue: BoardIssue) => world.board.addDocument(issue.id)],
    ['a new file', (issue: BoardIssue) => world.board.addFile(issue.id)],
    ['another status', (issue: BoardIssue) => Object.assign(issue, { status: 'in_progress' })],
  ])('never approves over %s the owner has not seen', async (_name, change) => {
    const issue = world.board.addIssue(MINE);
    world.board.addRun(issue.id);
    const requestId = await world.request(issue, 'review');
    change(issue);
    await expect(decide(issue, requestId, { kind: 'approve' })).rejects.toMatchObject({
      reason: 'changed',
      message: 'Úloha sa medzitým zmenila a nič sa neodoslalo. Pozri si ju znova.',
    });
    expect(world.writes).toEqual([]);
  });

  it.each([
    ['an agent reviews it', stage({ type: 'agent', agentId: ALEX_ID, userId: null }), ME],
    ['someone else reviews it', stage({ type: 'user', agentId: null, userId: 'colleague' }), ME],
    ['it waits for a colleague', null, 'colleague'],
  ])('asks nothing when %s', async (_name, executionState, assigneeUserId) => {
    const issue = world.board.addIssue({ ...MINE, executionState, assigneeUserId });
    expect((await world.detail(issue)).requests).toEqual([]);
  });

  it.each([
    ['their review', stage({ type: 'user', agentId: null, userId: 'colleague' }), ME],
    ['their task', null, 'colleague'],
  ])(
    'does not take %s from a colleague by a reply',
    async (_name, executionState, assigneeUserId) => {
      const issue = world.board.addIssue({ ...MINE, executionState, assigneeUserId });
      world.board.addRun(issue.id);
      expect((await world.detail(issue)).reply).toMatchObject({ allowed: false });
      const replyKey = await world.replyKey(issue);
      const message = { text: 'Ahoj', files: [], requestKey: randomUUID() };
      const input = { ref: refOf(issue), replyKey, ...message };
      await expect(world.source.reply(input, world.signal)).rejects.toMatchObject({
        reason: 'refused',
      });
      expect(world.writes).toEqual([]);
    },
  );

  it('passes on that the rules of the task forbid the approval', async () => {
    const issue = world.board.addIssue({ ...MINE, reviewPolicy: 'human_denied' });
    const requestId = await world.request(issue, 'review');
    await expect(decide(issue, requestId, { kind: 'approve' })).rejects.toMatchObject({
      message: 'Pravidlá tejto úlohy ti nedovoľujú ju schváliť.',
    });
  });

  it('checks a lost approval by the state of the task', async () => {
    const issue = world.board.addIssue(MINE);
    const requestId = await world.request(issue, 'review');
    const key = randomUUID();
    world.stub.tasks.loseNext({ method: 'PATCH', path: /issues/, isProcessed: false });
    expect(await decide(issue, requestId, { kind: 'approve' }, key)).toMatchObject({
      status: 'uncertain',
    });
    world.stub.tasks.loseNext({ method: 'PATCH', path: /issues/, isProcessed: true });
    expect(await decide(issue, requestId, { kind: 'approve' }, key)).toMatchObject({
      status: 'done',
    });
    expect(world.writes).toHaveLength(2);
  });
});
