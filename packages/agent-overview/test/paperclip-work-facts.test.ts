import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ALEX_ID, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { PaperclipWorkWorld } from './support/paperclip-work-world';

let world: PaperclipWorkWorld;

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

describe('facts about an opened Paperclip task', () => {
  it.each([
    ['in_progress', 'succeeded', 'finished'],
    ['in_progress', 'cancelled', 'stopped'],
    ['in_progress', 'interrupted', 'interrupted'],
    ['cancelled', 'succeeded', 'cancelled'],
    ['done', 'cancelled', 'finished'],
    ['in_progress', 'failed', null],
    ['in_progress', 'running', null],
  ])('splits the end of a task %s with a run %s', async (taskStatus, runStatus, ending) => {
    const issue = world.board.addIssue({ status: taskStatus });
    world.board.addRun(issue.id, { status: runStatus });
    expect((await world.detail(issue)).ending).toBe(ending);
  });

  it('counts the runs that work now', async () => {
    const issue = world.board.addIssue();
    world.board.addRun(issue.id);
    world.board.addRun(issue.id, { status: 'running' });
    world.board.addRun(issue.id, { status: 'queued', agentId: ALEX_ID });
    expect((await world.detail(issue)).workingRuns).toBe(2);
  });

  it('lists documents and files from the newest with the message they belong to', async () => {
    const { board } = world;
    const issue = board.addIssue();
    const brief = board.addFile(issue.id, { originalFilename: 'zadanie.pdf' });
    const removed = board.addComment(issue.id, '', { deletedAt: '2026-01-02T07:00:00.000Z' });
    const orphan = board.addFile(issue.id, { issueCommentId: removed.id });
    const document = board.addDocument(issue.id, { title: ' ' });
    const answer = board.addComment(issue.id, 'Hotovo.');
    const table = board.addFile(issue.id, { issueCommentId: answer.id });
    const { outputs, entries } = await world.detail(issue);
    expect(outputs).toMatchObject({
      complete: true,
      items: [
        { kind: 'file', file: { id: table.id }, entryId: answer.id, at: table.createdAt },
        { kind: 'document', key: 'report', title: 'report', at: document.updatedAt },
        { kind: 'file', file: { id: orphan.id }, entryId: null },
        { kind: 'file', file: { id: brief.id, name: 'zadanie.pdf' }, entryId: issue.id },
      ],
    });
    expect(entries[0]?.id).toBe(issue.id);
  });

  it('lists a file of a message that is not loaded yet without a place', async () => {
    const { board } = world;
    const issue = board.addIssue();
    const early = board.addComment(issue.id, 'Prvá správa');
    board.addFile(issue.id, { issueCommentId: early.id });
    Array.from({ length: 100 }, (_, index) =>
      board.addComment(issue.id, `Správa ${String(index)}`),
    );
    const detail = await world.detail(issue);
    expect(detail).toMatchObject({
      hasEarlier: true,
      outputs: { complete: true, items: [{ kind: 'file', entryId: null }] },
    });
    expect(detail.entries[0]).toMatchObject({ id: issue.id, markdown: issue.description });
  });

  it('names the role of an agent', async () => {
    world.board.agents = [
      { id: ROBIN_ID, name: 'Robin', status: 'idle', role: 'engineer', title: null },
      { id: ALEX_ID, name: 'Alex', status: 'paused', role: 'qa', title: 'Kontrola textov' },
    ];
    const roles = async () =>
      (await world.source.targets(world.signal)).flatMap(({ agents }) =>
        agents.map(({ role }) => role),
      );
    expect(await roles()).toEqual(['Vývoj', 'Kontrola textov']);
    world.board.agents = [
      { id: ROBIN_ID, name: 'Robin', status: 'idle', role: 'general' },
      { id: ALEX_ID, name: 'Alex', status: 'idle', role: 'translator' },
    ];
    expect(await roles()).toEqual([null, 'translator']);
  });
});
