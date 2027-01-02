import { randomUUID } from 'node:crypto';
import type { AgentWorkDecision } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AgentWorkReplyOf } from '../src/work/agent-work-source';
import type { BoardIssue } from './support/paperclip-board/board-types';
import { ME, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { PaperclipWorkWorld, refOf, textFile } from './support/paperclip-work-world';

type Message = Pick<AgentWorkReplyOf<'paperclip'>, 'text' | 'files' | 'requestKey'>;

const LOST_CHANGE = { method: 'PATCH', path: /issues/ };
const COMMENTS = { method: 'GET', path: /comments$/ };
const RETURN: AgentWorkDecision = { kind: 'return', note: 'Chýbajú ceny.' };

let world: PaperclipWorkWorld;

beforeEach(async () => {
  world = await PaperclipWorkWorld.open();
});

afterEach(async () => {
  await world.close();
});

const message = (files: Message['files'] = []): Message => ({
  text: 'Doplň ceny.',
  files,
  requestKey: randomUUID(),
});

const send = async (issue: BoardIssue, sent: Message) => {
  const replyKey = await world.replyKey(issue);
  return world.source.reply({ ref: refOf(issue), replyKey, ...sent }, world.signal);
};

const repeatAfterRestart = async (issue: BoardIssue, sent: Message) => {
  const replyKey = await world.replyKey(issue);
  return world
    .restarted()
    .reply({ ref: refOf(issue), replyKey, ...sent, repeated: true }, world.signal);
};

const talk = (issue: BoardIssue, count: number) => {
  Array.from({ length: count }, (_, index) =>
    world.board.addComment(issue.id, `Krok ${String(index)}`),
  );
};

const loseAnswerAndCheck = () => {
  world.stub.tasks.loseNext({
    ...LOST_CHANGE,
    isProcessed: true,
    meanwhile: () => {
      world.stub.tasks.loseNext({ ...COMMENTS, isProcessed: false });
    },
  });
};

const loseDeliveredReply = async (issue: BoardIssue, sent: Message) => {
  loseAnswerAndCheck();
  expect(await send(issue, sent)).toMatchObject({ status: 'uncertain' });
  expect(world.board.comments.at(-1)?.clientRequestId).toBe(sent.requestKey);
};

const traffic = () => ({ writes: world.writes.length, wakes: world.board.wakes.length });

describe('repeating an unconfirmed reply after a restart', () => {
  it.each([0, 99, 100, 101, 250])(
    'reports a reply that arrived and leaves the finished task alone after %i more comments',
    async (later) => {
      const issue = world.board.addIssue();
      const sent = message([textFile('a.txt', 'A')]);
      await loseDeliveredReply(issue, sent);
      talk(issue, later);
      issue.status = 'done';
      const before = traffic();
      expect(await repeatAfterRestart(issue, sent)).toEqual({ status: 'done', value: null });
      expect(traffic()).toEqual(before);
      expect(issue.status).toBe('done');
      expect(world.board.files).toHaveLength(1);
    },
  );

  it.each([
    [0, true],
    [100, true],
    [100, false],
    [199, true],
    [200, false],
    [230, true],
    [230, false],
  ])(
    'sends a reply that never arrived once over %i comments, anchor repeated: %s',
    async (earlier, repeatsAnchor) => {
      world.board.repeatsAnchor = repeatsAnchor;
      const issue = world.board.addIssue();
      talk(issue, earlier);
      const sent = message();
      world.stub.tasks.loseNext({ ...LOST_CHANGE, isProcessed: false });
      expect(await send(issue, sent)).toMatchObject({ status: 'uncertain' });
      expect(await repeatAfterRestart(issue, sent)).toMatchObject({ status: 'done' });
      expect(world.board.comments).toHaveLength(earlier + 1);
      expect(world.board.comments.at(-1)?.clientRequestId).toBe(sent.requestKey);
    },
  );

  it('stays uncertain and sends nothing when the history cannot be read to its end', async () => {
    const issue = world.board.addIssue();
    talk(issue, 120);
    const sent = message([textFile('a.txt', 'A')]);
    await loseDeliveredReply(issue, sent);
    issue.status = 'done';
    const replyKey = await world.replyKey(issue);
    const before = traffic();
    world.stub.tasks.loseNext({ ...COMMENTS, isProcessed: false, skip: 1 });
    const input = { ref: refOf(issue), replyKey, ...sent, repeated: true };
    expect(await world.restarted().reply(input, world.signal)).toMatchObject({
      status: 'uncertain',
      message: expect.stringContaining('znova nič neposlalo') as string,
    });
    expect(traffic()).toEqual(before);
    expect(issue.status).toBe('done');
  });

  it('never takes a page after a removed comment for the end of the history', async () => {
    const issue = world.board.addIssue();
    talk(issue, 99);
    const removed = world.board.addComment(issue.id, 'Zrušená správa');
    const sent = message();
    await loseDeliveredReply(issue, sent);
    issue.status = 'done';
    const replyKey = await world.replyKey(issue);
    const before = traffic();
    world.stub.tasks.meanwhile(COMMENTS, () => {
      world.stub.tasks.meanwhile(COMMENTS, () => {
        world.board.comments.splice(world.board.comments.indexOf(removed), 1);
      });
    });
    const input = { ref: refOf(issue), replyKey, ...sent, repeated: true };
    const restarted = world.restarted();
    expect(await restarted.reply(input, world.signal)).toMatchObject({ status: 'uncertain' });
    expect(await restarted.reply(input, world.signal)).toMatchObject({ status: 'done' });
    expect(traffic()).toEqual(before);
  });

  it('reads no older comments for a first reply', async () => {
    const issue = world.board.addIssue();
    talk(issue, 230);
    const replyKey = await world.replyKey(issue);
    world.stub.requests.length = 0;
    await world.source.reply({ ref: refOf(issue), replyKey, ...message() }, world.signal);
    expect(world.stub.requests.filter((request) => request.endsWith('/comments'))).toHaveLength(1);
  });

  it('reports a return that arrived and leaves the finished task alone', async () => {
    const issue = world.board.addIssue({
      status: 'in_review',
      assigneeAgentId: null,
      assigneeUserId: ME,
    });
    world.board.addRun(issue.id);
    const requestId = await world.request(issue, 'review');
    const input = { ref: refOf(issue), requestId, decision: RETURN, requestKey: randomUUID() };
    loseAnswerAndCheck();
    expect(await world.source.decide(input, world.signal)).toMatchObject({ status: 'uncertain' });
    talk(issue, 120);
    issue.status = 'done';
    const before = traffic();
    const again = world.restarted().decide({ ...input, repeated: true }, world.signal);
    expect(await again).toEqual({ status: 'done', value: null });
    expect(traffic()).toEqual(before);
    expect(issue.status).toBe('done');
  });
});

describe('repeating a reply with files after a restart', () => {
  const failAfterUpload = async (issue: BoardIssue, sent: Message) => {
    world.stub.tasks.loseNext({ ...LOST_CHANGE, isProcessed: false });
    expect(await send(issue, sent)).toMatchObject({ status: 'uncertain' });
    expect(world.board.files.at(-1)?.issueCommentId).toBeNull();
  };

  it('binds the file that is already stored instead of storing it again', async () => {
    const issue = world.board.addIssue();
    const sent = message([textFile('ceny.txt', 'Sto eur')]);
    await failAfterUpload(issue, sent);
    expect(await repeatAfterRestart(issue, sent)).toMatchObject({ status: 'done' });
    expect(world.board.files).toMatchObject([
      { originalFilename: 'ceny.txt', issueCommentId: world.board.comments[0]?.id },
    ]);
  });

  it.each([
    ['belongs to another comment', { issueCommentId: randomUUID() }],
    ['comes from a colleague', { createdByUserId: 'colleague' }],
    ['comes from an agent', { createdByUserId: null, createdByAgentId: ROBIN_ID }],
    ['has another name', { originalFilename: 'iné.txt' }],
    ['has another content', { bytes: Buffer.from('Dve eur') }],
  ])('stores the file when the one on the task %s', async (_name, patch) => {
    const issue = world.board.addIssue();
    const other = world.board.addFile(issue.id, {
      originalFilename: 'ceny.txt',
      bytes: Buffer.from('Sto eur'),
      ...patch,
    });
    const { issueCommentId } = other;
    const sent = message([textFile('ceny.txt', 'Sto eur')]);
    expect(await repeatAfterRestart(issue, sent)).toMatchObject({ status: 'done' });
    expect(other.issueCommentId).toBe(issueCommentId);
    expect(world.board.files).toHaveLength(2);
    expect(world.board.files[1]?.issueCommentId).toBe(world.board.comments[0]?.id);
  });
});
