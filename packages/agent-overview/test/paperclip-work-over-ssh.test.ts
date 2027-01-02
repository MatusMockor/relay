import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ME, ROBIN_ID } from './support/paperclip-board/paperclip-board';
import { eventually, PaperclipWorkWorld, refOf, textFile } from './support/paperclip-work-world';

describe('work with Paperclip over SSH', () => {
  let world: PaperclipWorkWorld;
  let folder: string;

  const connect = (host: string, isSlow = false) =>
    PaperclipWorkWorld.open(
      ({ port }) => ({
        kind: 'ssh',
        target: { host, user: 'demo', port: 2222 },
        servicePort: port,
      }),
      isSlow,
    );

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'relay-ssh-'));
    vi.stubEnv('SSH_STUB_LOG', join(folder, 'calls.log'));
  });

  afterEach(async () => {
    await world.close();
    vi.unstubAllEnvs();
    await rm(folder, { recursive: true });
  });

  it('reads, replies with a large file and returns a review', async () => {
    world = await connect('box.test', true);
    const { board, source, signal } = world;
    const issue = board.addIssue({
      status: 'in_review',
      assigneeAgentId: null,
      assigneeUserId: ME,
    });
    board.addRun(issue.id);
    const large = textFile('veľký.txt', 'x'.repeat(3 * 1024 * 1024));
    const replyKey = await world.replyKey(issue);
    await source.reply(
      {
        ref: refOf(issue),
        text: 'Tu je zdroj.',
        files: [large],
        requestKey: randomUUID(),
        replyKey,
      },
      signal,
    );
    expect(board.files[0]?.byteSize).toBe(large.bytes.length);
    const opened = await source.file(refOf(issue), board.files[0]?.id ?? '', signal);
    expect(opened.bytes.length).toBe(large.bytes.length);
    const connections = (await readFile(join(folder, 'calls.log'), 'utf8')).trim().split('\n');
    expect(connections.length).toBeLessThanOrEqual(2);
    const requestId = await world.request(issue, 'review');
    await source.decide(
      {
        ref: refOf(issue),
        requestId,
        decision: { kind: 'return', note: 'Chýbajú ceny.' },
        requestKey: randomUUID(),
      },
      signal,
    );
    expect(issue).toMatchObject({ status: 'todo', assigneeAgentId: ROBIN_ID });
  });

  it('keeps one connection tidy over many reads', async () => {
    world = await connect('box.test');
    const warnings: string[] = [];
    const note = ({ name }: Error) => warnings.push(name);
    process.on('warning', note);
    const watched = world.watch(world.board.addIssue());
    await eventually(() => {
      expect(world.stub.requests.length).toBeGreaterThan(80);
    });
    await watched.stop();
    process.off('warning', note);
    expect(warnings).toEqual([]);
    expect(watched.events).toHaveLength(1);
  });

  it('finds out about a message whose answer was lost', async () => {
    world = await connect('box.test');
    const issue = world.board.addIssue();
    const replyKey = await world.replyKey(issue);
    world.stub.tasks.loseNext({ method: 'PATCH', path: /issues/, isProcessed: true });
    const message = { text: 'Ahoj', files: [], requestKey: randomUUID() };
    const input = { ref: refOf(issue), replyKey, ...message };
    expect(await world.source.reply(input, world.signal)).toMatchObject({ status: 'done' });
    expect(world.board.comments).toHaveLength(1);
  });

  it('explains that the server refused the key', async () => {
    world = await connect('locked.test');
    const watched = world.watch(world.board.addIssue());
    await eventually(() => {
      expect(watched.events).toMatchObject([
        { type: 'problem', problem: { code: 'signInRequired' } },
      ]);
    });
    await watched.stop();
  });
});
