import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BoardIssue } from './support/paperclip-board/board-types';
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

describe('replying to a Paperclip task with files', () => {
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
});
