import type { AgentWorkDetail } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ALEX_ID, ME, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { eventually, PaperclipWorkWorld, refOf } from './support/paperclip-work-world';

let world: PaperclipWorkWorld;

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

describe('watching a Paperclip task', () => {
  it('shows the task from its assignment to the newest message', async () => {
    const { board } = world;
    const issue = board.addIssue({
      status: 'in_review',
      assigneeAgentId: null,
      assigneeUserId: ME,
    });
    const brief = board.addFile(issue.id);
    const run = board.addRun(issue.id);
    const answer = board.addComment(issue.id, 'Hotovo, pozri **správu**.');
    const table = board.addFile(issue.id, {
      issueCommentId: answer.id,
      originalFilename: 'tabuľka.csv',
      contentType: 'text/csv',
    });
    board.addComment(issue.id, '', { deletedAt: answer.createdAt });
    const document = board.addDocument(issue.id);
    const detail = await world.detail(issue);
    expect(detail).toMatchObject({
      ref: refOf(issue),
      title: issue.title,
      state: 'needsMe',
      place: 'Acme Demo',
      code: 'ACM-1',
      priority: 'Vysoká',
      agent: { id: ROBIN_ID, name: 'Robin', state: 'ready', canResume: false },
      hasEarlier: false,
      requests: [{ kind: 'review' }],
      working: false,
      stopKey: null,
      replyNotice: 'Tvoja správa odovzdá úlohu agentovi Robin.',
      reply: { allowed: true },
      acceptsFiles: true,
    });
    expect(detail.entries).toMatchObject([
      {
        kind: 'message',
        id: issue.id,
        author: { kind: 'me', name: 'Ty' },
        markdown: issue.description,
        files: [
          { id: brief.id, name: 'cenník.pdf', size: 4, mimeType: 'application/pdf', canOpen: true },
        ],
      },
      { kind: 'step', id: `run:${run.id}`, label: 'Robin: práca dokončená', state: 'done' },
      {
        kind: 'message',
        id: answer.id,
        author: { kind: 'agent', name: 'Robin' },
        files: [{ id: table.id, name: 'tabuľka.csv' }],
      },
      {
        kind: 'document',
        id: `document:${document.id}`,
        key: 'report',
        title: 'Porovnanie dodávateľov',
        excerpt: '# Porovnanie\n\nNajlacnejší je druhý dodávateľ.',
      },
    ]);
  });

  it('tells apart the owner, agents, other people and the service', async () => {
    const { board } = world;
    const issue = board.addIssue({ createdByUserId: null, createdByAgentId: ALEX_ID });
    const nobody = { authorAgentId: null, authorUserId: null };
    board.addComment(issue.id, 'a', { ...nobody, authorType: 'user', authorUserId: ME });
    board.addComment(issue.id, 'b', { ...nobody, authorType: 'user', authorUserId: 'colleague' });
    board.addComment(issue.id, 'c', { ...nobody, authorType: 'system' });
    const { entries } = await world.detail(issue);
    expect(entries.map((entry) => (entry.kind === 'message' ? entry.author : null))).toEqual([
      { kind: 'agent', name: 'Alex' },
      { kind: 'me', name: 'Ty' },
      { kind: 'other', name: 'Iný človek' },
      { kind: 'other', name: 'Paperclip' },
    ]);
  });

  it('follows the work and reads unchanged parts cheaply', async () => {
    const { board, stub } = world;
    const issue = board.addIssue();
    board.addDocument(issue.id);
    const run = board.addRun(issue.id, { status: 'running' });
    const watched = world.watch(issue);
    await eventually(() => {
      expect(watched.details().at(-1)).toMatchObject({
        state: 'working',
        stopKey: run.id,
      });
    });
    const polls = () => stub.requests.filter((item) => item.endsWith('/live-runs')).length;
    const seen = polls();
    await eventually(() => {
      expect(polls()).toBeGreaterThan(seen + 8);
    });
    expect(watched.details()).toHaveLength(1);
    expect(stub.requests.filter((item) => item.endsWith('/documents'))).toHaveLength(1);
    run.status = 'succeeded';
    board.addComment(issue.id, 'Prvá časť je hotová.');
    await eventually(() => {
      expect(watched.details().at(-1)?.entries.at(-1)).toMatchObject({
        markdown: 'Prvá časť je hotová.',
      });
      expect(watched.details().at(-1)?.stopKey).toBeNull();
    });
    await watched.stop();
    const afterStop = polls();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(polls()).toBeLessThanOrEqual(afterStop + 1);
  });

  it.each([
    [
      'an approval',
      (id: string) => world.board.addApproval(id),
      (detail: AgentWorkDetail) => detail.requests.some(({ kind }) => kind === 'confirmation'),
    ],
    [
      'a question',
      (id: string) => world.board.addInteraction(id, 'request_confirmation', { prompt: 'Áno?' }),
      (detail: AgentWorkDetail) => detail.requests.some(({ kind }) => kind === 'confirmation'),
    ],
    [
      'a document',
      (id: string) => world.board.addDocument(id),
      (detail: AgentWorkDetail) => detail.entries.some(({ kind }) => kind === 'document'),
    ],
    [
      'a file',
      (id: string) =>
        world.board.addFile(id, { originalFilename: 'nový.pdf', createdByAgentId: ROBIN_ID }),
      (detail: AgentWorkDetail) => JSON.stringify(detail.entries).includes('nový.pdf'),
    ],
  ])('shows %s created on an idle task with the next look', async (_name, create, isShown) => {
    const issue = world.board.addIssue();
    const watched = world.watch(issue);
    await eventually(() => {
      expect(watched.details()).toHaveLength(1);
    });
    create(issue.id);
    const before = world.stub.requests.length;
    const shownAt = () =>
      watched.events.findIndex((event) => event.type === 'detail' && isShown(event.detail));
    await eventually(() => {
      expect(shownAt()).toBeGreaterThan(0);
    });
    const looks = world.stub.requests
      .slice(before, watched.requestsBefore[shownAt()])
      .filter((item) => item.endsWith('/interactions'));
    expect(looks.length).toBeLessThanOrEqual(2);
    await watched.stop();
  });

  it('notices an agent that was paused meanwhile', async () => {
    const { board } = world;
    const issue = board.addIssue();
    const watched = world.watch(issue);
    await eventually(() => {
      expect(watched.details()).toHaveLength(1);
    });
    board.agents = [{ id: ROBIN_ID, name: 'Robin', status: 'paused' }];
    await eventually(() => {
      expect(watched.details().at(-1)?.agent).toMatchObject({ state: 'paused', canResume: true });
    });
    await watched.stop();
  });

  it('ends a planned retry together with the task', async () => {
    const issue = world.board.addIssue();
    world.board.addRun(issue.id, { status: 'scheduled_retry' });
    const retry = async () => (await world.detail(issue)).entries.find(({ id }) => id !== issue.id);
    expect(await retry()).toMatchObject({ label: 'Robin to skúsi znova', state: 'running' });
    issue.status = 'done';
    expect(await retry()).toMatchObject({
      label: 'Robin: ďalší pokus sa už nekoná',
      state: 'done',
    });
  });

  it('reports an outage once, then the recovery', async () => {
    const { board, stub } = world;
    const issue = board.addIssue();
    const watched = world.watch(issue);
    await eventually(() => {
      expect(watched.events).toHaveLength(1);
    });
    stub.status = 503;
    await eventually(() => {
      expect(watched.events).toHaveLength(2);
    });
    await new Promise((resolve) => setTimeout(resolve, 120));
    stub.status = 200;
    await eventually(() => {
      expect(watched.events.at(-1)).toEqual({ type: 'recovered' });
    });
    expect(watched.events).toMatchObject([
      { type: 'detail' },
      { type: 'problem', problem: { code: 'offline' } },
      { type: 'recovered' },
    ]);
    await watched.stop();
  });

  it.each([
    [401, 'signInRequired'],
    [500, 'offline'],
  ])('explains why status %i shows nothing', async (status, code) => {
    const issue = world.board.addIssue();
    world.stub.status = status;
    const watched = world.watch(issue);
    await eventually(() => {
      expect(watched.events).toMatchObject([{ type: 'problem', problem: { code } }]);
    });
    await watched.stop();
  });

  it('says when the task does not exist', async () => {
    const issue = world.board.addIssue();
    world.board.issues.length = 0;
    const watched = world.watch(issue);
    await eventually(() => {
      expect(watched.events).toMatchObject([{ type: 'problem', problem: { code: 'notFound' } }]);
    });
    await watched.stop();
  });

  it('pages back to the assignment without gaps or repeats', async () => {
    const { board, source, signal } = world;
    const issue = board.addIssue();
    const early = board.addRun(issue.id);
    const all = Array.from({ length: 230 }, (_, index) =>
      board.addComment(issue.id, `Správa ${String(index)}`),
    );
    const detail = await world.detail(issue);
    expect(detail.hasEarlier).toBe(true);
    const [assignment, oldest] = detail.entries;
    expect(assignment).toMatchObject({ id: issue.id, markdown: issue.description });
    expect(detail.entries.slice(1).map(({ id }) => id)).toEqual(all.slice(130).map(({ id }) => id));
    const second = await source.earlier(refOf(issue), oldest?.id ?? '', signal);
    expect(second.entries.map(({ id }) => id)).toEqual(all.slice(30, 130).map(({ id }) => id));
    expect(second.hasEarlier).toBe(true);
    const first = await source.earlier(refOf(issue), second.entries[0]?.id ?? '', signal);
    expect(first.entries.map(({ id }) => id)).toEqual([
      `run:${early.id}`,
      ...all.slice(0, 30).map(({ id }) => id),
    ]);
    expect(first.hasEarlier).toBe(false);
  });
});
