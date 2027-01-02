import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ALEX_ID, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { COMPANY_ID } from './support/paperclip-stub';
import { PaperclipWorkWorld, textFile } from './support/paperclip-work-world';

let world: PaperclipWorkWorld;

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

const start = (
  requestKey: string = randomUUID(),
  files: ReturnType<typeof textFile>[] = [],
  source = world.source,
) =>
  source.start(
    {
      work: {
        source: 'paperclip',
        companyId: COMPANY_ID,
        agentId: ROBIN_ID,
        text: 'Nájdi lacnejšiu tlačiareň.',
        files,
      },
      requestKey,
      sourceKey: 'paperclip-1',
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
          { id: ROBIN_ID, name: 'Robin', paused: false, role: null },
          { id: ALEX_ID, name: 'Alex', paused: true, role: null },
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

  it('continues the unfinished task with the same key, also after a restart', async () => {
    const requestKey = randomUUID();
    const files = [textFile('a.txt', 'A'), textFile('b.txt', 'B')];
    world.failUpload(1);
    expect(await start(requestKey, files)).toMatchObject({
      status: 'uncertain',
      message: expect.stringMatching(
        /^Úloha ACM-1 je založená, .*b\.txt.*pokračovať v nej\.$/,
      ) as string,
    });
    expect(world.board.issues[0]?.status).toBe('backlog');
    expect(world.board.wakes).toEqual([]);
    expect(await start(requestKey, files, world.restarted())).toMatchObject({ status: 'done' });
    expect(world.board.issues).toMatchObject([{ status: 'todo' }]);
    expect(world.board.files.map(({ originalFilename }) => originalFilename)).toEqual([
      'a.txt',
      'b.txt',
    ]);
    expect(world.board.wakes).toEqual([{ agentId: ROBIN_ID, reason: 'issue_status_changed' }]);
  });

  it('never shows the agent a file the owner took back', async () => {
    const requestKey = randomUUID();
    world.failUpload(1);
    await start(requestKey, [textFile('súkromné.txt', 'A'), textFile('b.txt', 'B')]);
    const again = await start(requestKey, [textFile('b.txt', 'B')]);
    expect(again).toMatchObject({
      status: 'uncertain',
      message: expect.stringContaining('súkromné.txt') as string,
    });
    expect(world.board.issues).toMatchObject([{ status: 'backlog' }]);
    expect(world.board.wakes).toEqual([]);
  });

  it('continues only for the agent the owner chose', async () => {
    const requestKey = randomUUID();
    world.failUpload(1);
    await start(requestKey, [textFile('a.txt', 'A'), textFile('b.txt', 'B')]);
    const [issue] = world.board.issues;
    Object.assign(issue ?? {}, { assigneeAgentId: ALEX_ID });
    const again = await start(requestKey, [textFile('a.txt', 'A'), textFile('b.txt', 'B')]);
    expect(again).toMatchObject({
      status: 'uncertain',
      message: expect.stringContaining('niekto iný') as string,
    });
    expect(issue?.status).toBe('backlog');
    expect(world.board.files).toHaveLength(1);
    expect(world.board.wakes).toEqual([]);
  });

  it('does not release a task reassigned during the last upload', async () => {
    world.stub.tasks.meanwhile({ method: 'POST', path: /attachments$/ }, () => {
      Object.assign(world.board.issues[0] ?? {}, { assigneeAgentId: ALEX_ID });
    });
    expect(await start(randomUUID(), [textFile('a.txt', 'A')])).toMatchObject({
      status: 'uncertain',
    });
    expect(world.board.issues[0]?.status).toBe('backlog');
  });

  it('confirms a start that arrived even when the task has moved on', async () => {
    const requestKey = randomUUID();
    const files = [textFile('a.txt', 'A')];
    world.stub.tasks.loseNext({ method: 'PATCH', path: /issues/, isProcessed: true });
    world.stub.tasks.loseNext({
      method: 'GET',
      path: /issues\/[^/]+$/,
      isProcessed: false,
      skip: 2,
    });
    expect(await start(requestKey, files)).toMatchObject({ status: 'uncertain' });
    Object.assign(world.board.issues[0] ?? {}, { status: 'in_review', assigneeAgentId: null });
    expect(await start(requestKey, files)).toMatchObject({ status: 'done' });
    expect(world.board.files).toHaveLength(1);
  });

  it('needs no further answer once a task without files was created', async () => {
    world.stub.tasks.loseNext({ method: 'GET', path: /issues\/[^/]+$/, isProcessed: false });
    expect(await start()).toMatchObject({ status: 'done' });
  });

  it('stores the same file from two folders once', async () => {
    const requestKey = randomUUID();
    const same = [textFile('a.txt', 'A'), textFile('priečinok\\a.txt', 'A')];
    world.failUpload(1);
    await start(requestKey, [...same, textFile('b.txt', 'B')]);
    expect(await start(requestKey, [...same, textFile('b.txt', 'B')])).toMatchObject({
      status: 'done',
    });
    expect(world.board.files).toHaveLength(2);
  });

  it('recognises an uploaded file whose name the server shortened', async () => {
    const requestKey = randomUUID();
    const files = [textFile('ceny\\január.txt', 'A'), textFile('b.txt', 'B')];
    world.failUpload(1);
    expect(await start(requestKey, files)).toMatchObject({ status: 'uncertain' });
    expect(await start(requestKey, files)).toMatchObject({ status: 'done' });
    expect(world.board.files).toHaveLength(2);
  });

  it('is not certain when the release to the agent was lost', async () => {
    const requestKey = randomUUID();
    const files = [textFile('a.txt', 'A')];
    world.stub.tasks.loseNext({ method: 'PATCH', path: /issues/, isProcessed: false });
    expect(await start(requestKey, files)).toMatchObject({ status: 'uncertain' });
    expect(await start(requestKey, files)).toMatchObject({ status: 'done' });
    expect(world.board.issues).toMatchObject([{ status: 'todo' }]);
    expect(world.board.files).toHaveLength(1);
  });

  it('creates nothing when a file is empty', async () => {
    const files = [textFile('a.txt', 'A'), textFile('prázdny.txt', '')];
    await expect(start(randomUUID(), files)).rejects.toMatchObject({
      reason: 'refused',
      message: expect.stringContaining('prázdny.txt') as string,
    });
    expect(world.writes).toEqual([]);
  });

  it('refuses an agent that is gone', async () => {
    world.board.agents = [];
    await expect(start()).rejects.toMatchObject({ reason: 'refused' });
    expect(world.writes).toEqual([]);
  });
});
