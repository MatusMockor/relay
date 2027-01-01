import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UnconfirmedWorkError } from '../src';
import { ALEX_ID, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { COMPANY_ID } from './support/paperclip-stub';
import { PaperclipWorkWorld, refOf, textFile } from './support/paperclip-work-world';

let world: PaperclipWorkWorld;

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

const start = (requestKey: string = randomUUID(), files: ReturnType<typeof textFile>[] = []) =>
  world.source.start(
    {
      work: {
        source: 'paperclip',
        companyId: COMPANY_ID,
        agentId: ROBIN_ID,
        text: 'Nájdi lacnejšiu tlačiareň.',
        files,
      },
      requestKey,
    },
    world.signal,
  );

describe('starting work in Paperclip', () => {
  it('offers agents that can take work', async () => {
    world.board.agents = [
      { id: ROBIN_ID, name: 'Robin', status: 'running' },
      { id: ALEX_ID, name: 'Alex', status: 'paused' },
      { id: randomUUID(), name: 'Sam', status: 'terminated' },
      { id: 'built-in', name: 'Služba', status: 'idle' },
    ];
    expect(await world.source.targets(world.signal)).toEqual([
      {
        companyId: COMPANY_ID,
        name: 'Acme Demo',
        agents: [
          { id: ROBIN_ID, name: 'Robin', paused: false },
          { id: ALEX_ID, name: 'Alex', paused: true },
        ],
      },
    ]);
  });

  it('creates a task that wakes the agent', async () => {
    const started = await start();
    const [issue] = world.board.issues;
    expect(started).toEqual({
      status: 'done',
      value: { source: 'paperclip', companyId: COMPANY_ID, issueId: issue?.id },
    });
    expect(issue).toMatchObject({
      status: 'todo',
      description: 'Nájdi lacnejšiu tlačiareň.',
      assigneeAgentId: ROBIN_ID,
    });
    expect(world.board.wakes).toHaveLength(1);
  });

  it('creates one task when the answer is lost and the owner repeats it', async () => {
    const requestKey = randomUUID();
    world.stub.tasks.loseNext({ method: 'POST', path: /issues$/, isProcessed: true });
    expect(await start(requestKey)).toMatchObject({ status: 'uncertain' });
    expect(await start(requestKey)).toMatchObject({ status: 'done' });
    expect(world.board.issues).toHaveLength(1);
  });

  it('creates a new task for the same words ordered again', async () => {
    world.board.addIssue({ title: 'Nájdi lacnejšiu tlačiareň.' });
    const [first, second] = [await start(), await start()];
    expect(world.board.issues).toHaveLength(3);
    expect(first).not.toEqual(second);
  });

  it('continues an unfinished task when the owner sends it again as new', async () => {
    const bad = [textFile('a.txt', 'A'), textFile('b.txt', '')];
    await expect(start(randomUUID(), bad)).rejects.toMatchObject({ reason: 'refused' });
    await expect(start(randomUUID(), bad)).rejects.toMatchObject({ reason: 'refused' });
    const good = [textFile('a.txt', 'A'), textFile('b.txt', 'B')];
    await start(randomUUID(), good);
    expect(world.board.issues).toMatchObject([{ status: 'todo' }]);
    expect(world.board.files.map(({ originalFilename }) => originalFilename)).toEqual([
      'a.txt',
      'b.txt',
    ]);
    await start(randomUUID(), good);
    expect(world.board.issues).toHaveLength(2);
  });

  it('does not continue a task that was cancelled in Paperclip meanwhile', async () => {
    await expect(start(randomUUID(), [textFile('b.txt', '')])).rejects.toMatchObject({
      reason: 'refused',
    });
    Object.assign(world.board.issues[0] ?? {}, { status: 'cancelled' });
    await start(randomUUID(), [textFile('b.txt', 'B')]);
    expect(world.board.issues).toMatchObject([{ status: 'cancelled' }, { status: 'todo' }]);
  });

  it('wakes the agent only when its files are there', async () => {
    const requestKey = randomUUID();
    const first = start(requestKey, [textFile('a.txt', 'A'), textFile('b.txt', '')]);
    await expect(first).rejects.toMatchObject({
      message: expect.stringContaining(
        'Úloha ACM-1 je založená, ale agent ešte nezačal.',
      ) as string,
    });
    expect(world.board.issues[0]?.status).toBe('backlog');
    expect(world.board.wakes).toEqual([]);
    await start(requestKey, [textFile('a.txt', 'A'), textFile('b.txt', 'B')]);
    expect(world.board.issues).toMatchObject([{ status: 'todo' }]);
    expect(world.board.files).toHaveLength(2);
    expect(world.board.wakes).toEqual([{ agentId: ROBIN_ID, reason: 'issue_status_changed' }]);
  });

  it('refuses an agent that is gone', async () => {
    world.board.agents = [];
    await expect(start()).rejects.toMatchObject({ reason: 'refused' });
    expect(world.writes).toEqual([]);
  });
});

describe('acting on a Paperclip task', () => {
  it('stops only the work on this task', async () => {
    const issue = world.board.addIssue();
    const run = world.board.addRun(issue.id, { status: 'running' });
    const other = world.board.addRun(world.board.addIssue().id, { status: 'running' });
    const input = { ref: refOf(issue), stopKey: run.id };
    await world.source.stop(input, world.signal);
    expect([run.status, other.status]).toEqual(['cancelled', 'running']);
    await expect(world.source.stop(input, world.signal)).rejects.toMatchObject({
      message: 'Na úlohe teraz nikto nepracuje.',
    });
  });

  it('admits that a stop without an answer is not certain', async () => {
    const issue = world.board.addIssue();
    const { id } = world.board.addRun(issue.id, { status: 'running' });
    world.stub.tasks.loseNext({ method: 'POST', path: /cancel$/, isProcessed: false });
    await expect(
      world.source.stop({ ref: refOf(issue), stopKey: id }, world.signal),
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
      message: 'Agent nie je pozastavený.',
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
  });
});
