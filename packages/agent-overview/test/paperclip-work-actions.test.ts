import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UnconfirmedWorkError } from '../src';
import { ALEX_ID, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { PaperclipWorkWorld, refOf } from './support/paperclip-work-world';

let world: PaperclipWorkWorld;

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

describe('acting on a Paperclip task', () => {
  it('stops only the work on this task', async () => {
    const issue = world.board.addIssue();
    const run = world.board.addRun(issue.id, { status: 'running' });
    const other = world.board.addRun(world.board.addIssue().id, { status: 'running' });
    const stopKey = (await world.detail(issue)).stopKey ?? '';
    await world.source.stop({ ref: refOf(issue), stopKey }, world.signal);
    expect([run.status, other.status]).toEqual(['cancelled', 'running']);
    expect((await world.detail(issue)).stopKey).toBeNull();
  });

  it('never stops work the owner has not seen', async () => {
    const issue = world.board.addIssue();
    const seen = world.board.addRun(issue.id, { status: 'running' });
    const stopKey = (await world.detail(issue)).stopKey ?? '';
    seen.status = 'succeeded';
    const stopping = () => world.source.stop({ ref: refOf(issue), stopKey }, world.signal);
    await expect(stopping()).rejects.toMatchObject({ reason: 'changed' });
    const next = world.board.addRun(issue.id, { status: 'running' });
    await expect(stopping()).rejects.toMatchObject({ reason: 'changed' });
    expect(next.status).toBe('running');
    expect(world.writes).toEqual([]);
  });

  it('stops the rest of the shown work and leaves the newer one', async () => {
    const issue = world.board.addIssue();
    const [finished, shown] = [1, 2].map(() => world.board.addRun(issue.id, { status: 'running' }));
    const stopKey = (await world.detail(issue)).stopKey ?? '';
    Object.assign(finished ?? {}, { status: 'succeeded' });
    const newer = world.board.addRun(issue.id, { status: 'running' });
    await world.source.stop({ ref: refOf(issue), stopKey }, world.signal);
    expect([finished, shown, newer].map((run) => run?.status)).toEqual([
      'succeeded',
      'cancelled',
      'running',
    ]);
  });

  it('never resumes another agent than the shown one', async () => {
    world.board.agents.forEach((agent) => {
      agent.status = 'paused';
    });
    const issue = world.board.addIssue();
    issue.assigneeAgentId = ALEX_ID;
    await expect(
      world.source.resumeAgent({ ref: refOf(issue), agentId: ROBIN_ID }, world.signal),
    ).rejects.toMatchObject({ reason: 'changed' });
    expect(world.writes).toEqual([]);
  });

  it('admits that a stop without an answer is not certain', async () => {
    const issue = world.board.addIssue();
    world.board.addRun(issue.id, { status: 'running' });
    world.stub.tasks.loseNext({ method: 'POST', path: /cancel$/, isProcessed: false });
    const stopKey = (await world.detail(issue)).stopKey ?? '';
    await expect(
      world.source.stop({ ref: refOf(issue), stopKey }, world.signal),
    ).rejects.toBeInstanceOf(UnconfirmedWorkError);
  });

  it('resumes the paused agent on request and survives a lost answer', async () => {
    world.board.agents = [{ id: ROBIN_ID, name: 'Robin', status: 'paused' }];
    const issue = world.board.addIssue();
    world.stub.tasks.loseNext({ method: 'POST', path: /resume$/, isProcessed: true });
    await world.source.resumeAgent({ ref: refOf(issue), agentId: ROBIN_ID }, world.signal);
    expect(world.board.agents[0]?.status).toBe('idle');
    await expect(
      world.source.resumeAgent({ ref: refOf(issue), agentId: ROBIN_ID }, world.signal),
    ).rejects.toMatchObject({
      message: 'Agent už nie je pozastavený.',
    });
  });

  it('does not take an agent that is gone for a resumed one', async () => {
    const agent = { id: ROBIN_ID, name: 'Robin', status: 'paused' };
    world.board.agents = [agent];
    const issue = world.board.addIssue();
    world.stub.tasks.loseNext({
      method: 'POST',
      path: /resume$/,
      isProcessed: false,
      meanwhile: () => {
        agent.status = 'terminated';
      },
    });
    await expect(
      world.source.resumeAgent({ ref: refOf(issue), agentId: ROBIN_ID }, world.signal),
    ).rejects.toMatchObject({
      name: 'LostAnswerError',
    });
  });

  it('opens documents and files of the task only', async () => {
    const issue = world.board.addIssue();
    const document = world.board.addDocument(issue.id);
    const file = world.board.addFile(issue.id);
    const foreign = world.board.addFile(world.board.addIssue().id);
    const { source, signal } = world;
    expect(await source.document(refOf(issue), 'report', signal)).toEqual({
      title: 'Porovnanie dodávateľov',
      markdown: document.body,
      at: document.updatedAt,
    });
    const opened = await source.file(refOf(issue), file.id, signal);
    expect(opened).toMatchObject({ name: 'cenník.pdf', mimeType: 'application/pdf' });
    expect([...opened.bytes]).toEqual([0, 255, 128, 10]);
    const missing = { reason: 'notFound' };
    await expect(source.document(refOf(issue), 'other', signal)).rejects.toMatchObject({
      ...missing,
      message: 'Dokument v Paperclipe neexistuje.',
    });
    await expect(source.document(refOf(issue), '../x', signal)).rejects.toMatchObject(missing);
    await expect(source.file(refOf(issue), foreign.id, signal)).rejects.toMatchObject(missing);
  });

  it('finds tasks behind links inside messages', async () => {
    const issue = world.board.addIssue();
    const ref = refOf(issue);
    const resolve = (path: string) => world.source.resolveLink(ref, path, world.signal);
    expect(await resolve('/ACM/issues/ACM-1#document-report')).toEqual(ref);
    expect(await resolve(`/ACM/issues/${issue.id}`)).toEqual(ref);
    const asked = world.stub.requests.length;
    expect(await resolve('/ACM/agents/robin')).toBeNull();
    expect(await resolve('//evil.test/issues/ACM-1')).toBeNull();
    expect(await resolve('https://evil.test/ACM/issues/ACM-1')).toBeNull();
    expect(world.stub.requests).toHaveLength(asked);
    expect(await resolve('/ACM/issues/ACM-99')).toBeNull();
    expect(await resolve('/OTH/issues/OTH-1')).toBeNull();
    expect(await resolve(`/ACM/issues/${randomUUID()}`)).toBeNull();
    const foreign = world.board.addIssue({ companyId: randomUUID(), identifier: 'OTH-1' });
    expect(await resolve(`/issues/${foreign.id}`)).toBeNull();
    const touching = /^GET \/api\/issues\/[^/]+$/;
    expect(world.stub.requests.filter((request) => touching.test(request))).toEqual([]);
  });
});
