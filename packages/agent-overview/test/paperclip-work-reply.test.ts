import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardIssue } from './support/paperclip-board/board-types';
import { ALEX_ID, ME, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { PaperclipWorkWorld, refOf, textFile } from './support/paperclip-work-world';

let world: PaperclipWorkWorld;

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

const reply = async (
  issue: BoardIssue,
  text: string,
  requestKey: string = randomUUID(),
  files: ReturnType<typeof textFile>[] = [],
  replyKey?: string,
) =>
  world.source.reply(
    {
      ref: refOf(issue),
      text,
      files,
      requestKey,
      replyKey: replyKey ?? (await world.replyKey(issue)),
    },
    world.signal,
  );

describe('replying to a Paperclip task', () => {
  it('sends one comment to the assigned agent and leaves the status alone', async () => {
    const issue = world.board.addIssue();
    const requestKey = randomUUID();
    expect(await reply(issue, 'Pridaj aj ceny.', requestKey)).toEqual({
      status: 'done',
      value: null,
    });
    expect(world.writes).toEqual([`PATCH /api/issues/${issue.id}`]);
    expect(world.stub.tasks.bodies[0]?.json).toEqual({
      comment: 'Pridaj aj ceny.',
      commentClientRequestId: requestKey,
    });
    expect(issue.status).toBe('in_progress');
    expect(world.board.wakes).toEqual([{ agentId: ROBIN_ID, reason: 'issue_commented' }]);
  });

  it.each(['done', 'cancelled'])('reopens a %s task and says so beforehand', async (status) => {
    const issue = world.board.addIssue({ status });
    const { entries, replyNotice } = await world.detail(issue);
    expect(entries.at(-1)).toMatchObject({ kind: 'step', detail: null });
    expect(replyNotice).toBe('Tvoja správa úlohu znova otvorí a pošle ju agentovi Robin.');
    await reply(issue, 'Ešte jedna vec.');
    expect(issue.status).toBe('todo');
    expect(world.board.wakes).toEqual([{ agentId: ROBIN_ID, reason: 'issue_status_changed' }]);
  });

  it.each([
    ['is closed', { status: 'done' }],
    ['got another agent', { assigneeAgentId: ALEX_ID }],
    ['went to a colleague', { assigneeAgentId: null, assigneeUserId: 'colleague' }],
    ['is blocked', { status: 'blocked' }],
  ])('sends nothing when the task meanwhile %s', async (_name, change) => {
    const issue = world.board.addIssue();
    const replyKey = await world.replyKey(issue);
    Object.assign(issue, change);
    await expect(reply(issue, 'Ahoj', randomUUID(), [], replyKey)).rejects.toMatchObject({
      reason: 'changed',
    });
    expect(world.writes).toEqual([]);
  });

  it('sends nothing when the task is closed during the upload', async () => {
    const issue = world.board.addIssue();
    world.stub.tasks.loseNext({
      method: 'POST',
      path: /attachments$/,
      isProcessed: true,
      meanwhile: () => {
        issue.status = 'done';
      },
    });
    const files = [textFile('a.txt', 'A')];
    await expect(reply(issue, 'Ahoj', randomUUID(), files)).rejects.toMatchObject({
      reason: 'changed',
    });
    expect(issue.status).toBe('done');
    expect(world.board.comments).toEqual([]);
    await reply(issue, 'Ahoj', randomUUID(), files);
    expect(world.board.files).toHaveLength(1);
  });

  it('keeps the meaning of a reply while messages and work go on', async () => {
    const issue = world.board.addIssue();
    const replyKey = await world.replyKey(issue);
    world.board.addComment(issue.id, 'Pracujem.');
    world.board.addRun(issue.id, { status: 'running' });
    issue.status = 'todo';
    expect(await world.replyKey(issue)).toBe(replyKey);
  });

  it('warns that a reply may start a blocked task', async () => {
    const issue = world.board.addIssue({ status: 'blocked' });
    expect((await world.detail(issue)).replyNotice).toContain('zablokovaná');
  });

  it('hands a task of the owner to the agent that worked on it', async () => {
    const issue = world.board.addIssue({
      status: 'in_review',
      assigneeAgentId: null,
      assigneeUserId: ME,
    });
    world.board.addRun(issue.id);
    expect((await world.detail(issue)).replyNotice).toBe(
      'Tvoja správa odovzdá úlohu agentovi Robin.',
    );
    await reply(issue, 'Odkiaľ je tá cena?');
    expect(issue).toMatchObject({
      status: 'in_review',
      assigneeAgentId: ROBIN_ID,
      assigneeUserId: null,
    });
  });

  it('does not guess between two agents', async () => {
    const issue = world.board.addIssue({ assigneeAgentId: null, assigneeUserId: ME });
    world.board.addRun(issue.id, { agentId: ALEX_ID });
    world.board.addComment(issue.id, 'Hotovo.');
    const { agent, reply: allowed } = await world.detail(issue);
    expect(agent).toBeNull();
    expect(allowed).toMatchObject({ allowed: false });
    await expect(reply(issue, 'Ahoj')).rejects.toMatchObject({
      reason: 'refused',
      message: expect.stringContaining('viac agentov') as string,
    });
    expect(world.writes).toEqual([]);
  });

  it('never wakes a paused agent by itself', async () => {
    world.board.agents = [{ id: ROBIN_ID, name: 'Robin', status: 'paused' }];
    const issue = world.board.addIssue();
    await reply(issue, 'Keď sa vrátiš, pozri ceny.');
    expect(world.board.agents[0]?.status).toBe('paused');
  });

  it('uploads files first and binds them to the same comment', async () => {
    const issue = world.board.addIssue();
    const files = [textFile('otázky.txt', 'Koľko?'), textFile('b.txt', 'B')];
    await reply(issue, '', randomUUID(), files);
    const [comment] = world.board.comments;
    expect(comment?.body).toBe('otázky.txt, b.txt');
    expect(world.board.files).toMatchObject([
      { originalFilename: 'otázky.txt', contentType: 'text/plain', issueCommentId: comment?.id },
      { originalFilename: 'b.txt', issueCommentId: comment?.id },
    ]);
    expect(world.board.files[0]?.bytes.toString('utf8')).toBe('Koľko?');
  });

  it('sends nothing when a file fails and continues where it stopped', async () => {
    const issue = world.board.addIssue();
    const files = [textFile('a.txt', 'A'), textFile('b.txt', '')];
    const requestKey = randomUUID();
    await expect(reply(issue, 'Prílohy', requestKey, files)).rejects.toMatchObject({
      message: expect.stringMatching(/b\.txt .*Správa sa neodoslala\./) as string,
    });
    expect(world.board.comments).toEqual([]);
    await reply(issue, 'Prílohy', requestKey, [textFile('a.txt', 'A'), textFile('b.txt', 'B')]);
    expect(world.board.files.map(({ originalFilename }) => originalFilename)).toEqual([
      'a.txt',
      'b.txt',
    ]);
  });

  it('never stores a file twice when the owner sends the message again as new', async () => {
    const issue = world.board.addIssue();
    world.board.addFile(issue.id, {
      originalFilename: 'zadanie.txt',
      bytes: Buffer.from('Zadanie'),
    });
    const brief = textFile('zadanie.txt', 'Zadanie');
    const failing = [textFile('a.txt', 'A'), brief, textFile('b.txt', '')];
    await expect(reply(issue, 'Prílohy', randomUUID(), failing)).rejects.toMatchObject({
      reason: 'refused',
    });
    world.stub.tasks.loseNext({ method: 'POST', path: /attachments$/, isProcessed: true });
    await reply(issue, 'Prílohy', randomUUID(), [
      textFile('a.txt', 'A'),
      brief,
      textFile('b.txt', 'B'),
    ]);
    const commentId = world.board.comments[0]?.id;
    expect(
      world.board.files.map(({ originalFilename, issueCommentId }) => [
        originalFilename,
        issueCommentId,
      ]),
    ).toEqual([
      ['zadanie.txt', null],
      ['a.txt', commentId],
      ['zadanie.txt', commentId],
      ['b.txt', commentId],
    ]);
  });

  it('attaches only the files of the last attempt', async () => {
    const issue = world.board.addIssue();
    const requestKey = randomUUID();
    const failing = [textFile('a.txt', 'A'), textFile('b.txt', '')];
    await expect(reply(issue, 'Prílohy', requestKey, failing)).rejects.toMatchObject({
      reason: 'refused',
    });
    await reply(issue, 'Prílohy', requestKey, [textFile('c.txt', 'C')]);
    const [comment] = world.board.comments;
    expect(
      world.board.files
        .filter(({ issueCommentId }) => issueCommentId === comment?.id)
        .map(({ originalFilename }) => originalFilename),
    ).toEqual(['c.txt']);
  });

  it('finds out that a message arrived although the answer was lost', async () => {
    const issue = world.board.addIssue();
    world.stub.tasks.loseNext({ method: 'PATCH', path: /issues/, isProcessed: true });
    expect(await reply(issue, 'Ahoj')).toEqual({ status: 'done', value: null });
    expect(world.board.comments).toHaveLength(1);
  });

  it('admits that it does not know and repeats only with the same key', async () => {
    const issue = world.board.addIssue();
    const requestKey = randomUUID();
    world.stub.tasks.loseNext({ method: 'PATCH', path: /issues/, isProcessed: false });
    expect(await reply(issue, 'Ahoj', requestKey)).toMatchObject({ status: 'uncertain' });
    expect(world.writes).toHaveLength(1);
    expect(await reply(issue, 'Ahoj', requestKey)).toMatchObject({ status: 'done' });
    expect(world.board.comments).toHaveLength(1);
  });

  it('does not send a late message twice', async () => {
    const issue = world.board.addIssue();
    const requestKey = randomUUID();
    const replyKey = await world.replyKey(issue);
    world.stub.tasks.loseNext({ method: 'PATCH', path: /issues/, isProcessed: true });
    world.stub.tasks.loseNext({
      method: 'GET',
      path: /comments$/,
      isProcessed: false,
      skip: 1,
    });
    expect(await reply(issue, 'Ahoj', requestKey, [], replyKey)).toMatchObject({
      status: 'uncertain',
    });
    issue.status = 'in_review';
    expect(await reply(issue, 'Ahoj', requestKey, [], replyKey)).toMatchObject({
      status: 'done',
    });
    expect(world.writes).toHaveLength(1);
    expect(issue.status).toBe('in_review');
  });

  it('explains a paused task and a dead service', async () => {
    const issue = world.board.addIssue({ isHeld: true });
    await expect(reply(issue, 'Ahoj')).rejects.toMatchObject({
      message: 'Úloha je v Paperclipe pozastavená. Najprv ju tam spusti.',
    });
    const replyKey = await world.replyKey(issue);
    await world.stub.stop();
    await expect(reply(issue, 'Ahoj', randomUUID(), [], replyKey)).rejects.toMatchObject({
      status: 'offline',
    });
  });

  it('talks in an agent conversation through its own route', async () => {
    const issue = world.board.addIssue({ conversationAgentId: ROBIN_ID, assigneeAgentId: null });
    await reply(issue, 'Ahoj');
    expect(world.writes).toEqual([`POST /api/issues/${issue.id}/comments`]);
    expect(world.board.comments[0]?.body).toBe('Ahoj');
  });

  it('shows the sent message at once', async () => {
    const slow = await PaperclipWorkWorld.open(undefined, true);
    const issue = slow.board.addIssue();
    const closed = slow.watch(issue);
    const watched = slow.watch(issue);
    await vi.waitFor(() => {
      expect([...closed.details(), ...watched.details()]).toHaveLength(2);
    });
    await closed.stop();
    const requestKey = randomUUID();
    const replyKey = watched.details()[0]?.replyKey ?? '';
    await slow.source.reply(
      { ref: refOf(issue), text: 'Ahoj', files: [], requestKey, replyKey },
      slow.signal,
    );
    await vi.waitFor(() => {
      expect(watched.details().at(-1)?.entries.at(-1)).toMatchObject({
        markdown: 'Ahoj',
        requestKey,
      });
    });
    await watched.stop();
    await slow.close();
  });
});
