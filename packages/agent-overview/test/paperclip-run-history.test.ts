import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import { FULL_READ_INTERVAL_MS } from '../src/paperclip/paperclip-run-history';
import { AGENT_ID, issueId, PaperclipStub } from './support/paperclip-stub';
import { EXPIRED, NOW, OLD, readSource, RECENT, statesByTitle } from './support/reading';

const CUT = 'Zoznam je skrátený.';

const run = (index: number, status: string, patch = {}) => ({
  id: `run-${String(index)}`,
  agentId: AGENT_ID,
  status,
  issueId: issueId(index),
  createdAt: RECENT,
  startedAt: RECENT,
  finishedAt: RECENT,
  ...patch,
});

const many = (count: number, createdAt: string) =>
  Array.from({ length: count }, (_, index) =>
    run(1, 'succeeded', { id: `${createdAt}-${String(index)}`, createdAt, finishedAt: OLD }),
  );

const longRun = (status: string, finishedAt: string | null) =>
  run(2, status, { createdAt: EXPIRED, startedAt: EXPIRED, finishedAt });

describe('Paperclip run history', () => {
  let stub: PaperclipStub;
  let now: Date;
  let source: PaperclipAgentSource;

  const read = async () => {
    const before = stub.requests.length;
    const { runs, detail } = await readSource(source);
    const requests = stub.requests.slice(before);
    return {
      states: statesByTitle(runs),
      detail,
      pages: requests.filter((path) => path.endsWith('/heartbeat-runs')).length,
      issuePages: requests.filter((path) => path.endsWith('/issues')).length,
    };
  };
  const wait = (ms: number) => {
    now = new Date(now.getTime() + ms);
  };

  beforeEach(async () => {
    stub = await new PaperclipStub().start();
    now = NOW;
    source = new PaperclipAgentSource({
      config: { connection: { kind: 'direct', baseUrl: stub.url }, webUrl: null },
      now: () => now,
    });
  });

  afterEach(async () => {
    await stub.stop();
  });

  it.each([
    ['newer runs', RECENT],
    ['runs from before the window', EXPIRED],
  ])('shows a fresh failure of a long run behind many %s', async (_case, createdAt) => {
    stub.finished = [...many(250, createdAt), longRun('failed', RECENT)];

    expect(await read()).toMatchObject({ states: { 'Úloha 2': 'failed' }, detail: null, pages: 1 });
  });

  it('says the list is cut when the longest answer does not reach the end of the window', async () => {
    stub.finished = [...many(1_000, OLD), run(2, 'failed', { createdAt: OLD })];

    expect(await read()).toMatchObject({ states: {}, detail: CUT, pages: 1 });
    wait(15_000);
    expect(await read()).toMatchObject({ states: {}, detail: CUT, pages: 1 });
  });

  it('does not say the list is cut once the answer reached past the window', async () => {
    stub.finished = [run(2, 'failed'), ...many(900, OLD), ...many(200, EXPIRED)];

    expect(await read()).toMatchObject({ states: { 'Úloha 2': 'failed' }, detail: null, pages: 1 });
    wait(15_000);
    expect(await read()).toMatchObject({ states: { 'Úloha 2': 'failed' }, detail: null, pages: 1 });
  });

  it('reads the whole history only every five minutes and remembers it meanwhile', async () => {
    stub.finished = [...many(250, EXPIRED), longRun('failed', RECENT)];
    expect(await read()).toMatchObject({ pages: 1, issuePages: 1 });

    stub.finished = [run(3, 'failed'), ...stub.finished];
    wait(15_000);
    expect(await read()).toMatchObject({
      states: { 'Úloha 2': 'failed', 'Úloha 3': 'failed' },
      detail: null,
      pages: 1,
    });

    stub.finished = [run(3, 'failed'), ...many(250, EXPIRED), longRun('succeeded', RECENT)];
    wait(FULL_READ_INTERVAL_MS);
    expect(await read()).toMatchObject({
      states: { 'Úloha 2': 'done', 'Úloha 3': 'failed' },
      pages: 1,
    });
  });

  const others = (count: number) =>
    Array.from({ length: count }, (_, index) => issueId(10_000 + index));

  it('remembers the names of tasks that changed long ago', async () => {
    stub.changedIssues = others(150);
    stub.finished = [run(2, 'failed')];
    expect(await read()).toMatchObject({ states: { 'Úloha 2': 'failed' }, issuePages: 1 });
    wait(15_000);
    expect(await read()).toMatchObject({ states: { 'Úloha 2': 'failed' }, issuePages: 1 });

    stub.finished = [run(3, 'failed'), ...stub.finished];
    wait(15_000);
    expect(await read()).toMatchObject({
      states: { 'Úloha 2': 'failed', 'Úloha 3': 'failed' },
      issuePages: 2,
    });
  });

  it('notices a closed task also when many others changed after it', async () => {
    stub.finished = [run(2, 'failed')];
    await read();
    stub.issueStatuses.set(issueId(2), 'done');
    stub.changedIssues = others(150);
    wait(15_000);
    expect(await read()).toMatchObject({ states: {}, issuePages: 2 });
  });

  it('finds a closed task behind a thousand newer ones', async () => {
    stub.finished = [run(2, 'failed')];
    stub.issueStatuses.set(issueId(2), 'done');
    stub.changedIssues = others(1_200);
    expect(await read()).toMatchObject({ states: {}, issuePages: 2 });
  });

  it('hides a failure as soon as its task is closed', async () => {
    stub.finished = [run(2, 'failed')];
    await read();
    stub.issueStatuses.set(issueId(2), 'done');
    wait(15_000);
    expect(await read()).toMatchObject({ states: {}, issuePages: 1 });
  });

  it('notices a long run that fails between two full reads', async () => {
    stub.finished = [...many(250, EXPIRED), longRun('running', null)];
    expect((await read()).states).toEqual({});

    stub.finished = [...many(250, EXPIRED), longRun('failed', RECENT)];
    wait(FULL_READ_INTERVAL_MS);
    expect((await read()).states).toEqual({ 'Úloha 2': 'failed' });
  });

  it.each([
    ['failed', 'failed'],
    ['succeeded', 'done'],
  ])('shows with the next reading that a long live run %s', async (status, state) => {
    stub.live = [run(2, 'running')];
    stub.finished = [...many(250, EXPIRED), longRun('running', null)];
    expect((await read()).states).toEqual({ 'Úloha 2': 'working' });

    stub.live = [];
    stub.finished = [...many(250, EXPIRED), longRun(status, RECENT)];
    wait(15_000);
    expect(await read()).toMatchObject({ states: { 'Úloha 2': state }, pages: 1 });
    const reads = () => stub.requests.filter((path) => path.endsWith('/heartbeat-runs/run-2'));
    wait(15_000);
    expect((await read()).states).toEqual({ 'Úloha 2': state });
    expect(reads()).toHaveLength(1);
  });

  const singleReads = () =>
    stub.requests.filter((path) => path.includes('/api/heartbeat-runs/')).length;

  it('shows at once how all of many long live runs ended', async () => {
    const ended = Array.from({ length: 45 }, (_, index) => index + 2);
    stub.live = ended.map((index) => run(index, 'running'));
    stub.finished = many(250, EXPIRED);
    await read();

    stub.live = [];
    stub.finished.push(...ended.map((index) => run(index, 'failed', { createdAt: EXPIRED })));
    wait(15_000);
    expect(Object.values((await read()).states)).toEqual(ended.map(() => 'failed'));
  });

  it('asks again about an ended run when its first reading failed', async () => {
    stub.live = [run(2, 'running')];
    stub.finished = [...many(250, EXPIRED), longRun('running', null)];
    await read();

    stub.live = [];
    stub.finished = [...many(250, EXPIRED), longRun('failed', RECENT)];
    stub.runStatus = 503;
    wait(15_000);
    await read();
    stub.runStatus = 200;
    wait(15_000);
    expect((await read()).states).toEqual({ 'Úloha 2': 'failed' });
  });

  it('shows the end of a run that first waited for another attempt', async () => {
    stub.finished = [...many(250, EXPIRED), longRun('scheduled_retry', null)];
    await read();
    stub.live = [run(2, 'running')];
    wait(15_000);
    await read();

    stub.live = [];
    stub.finished = [...many(250, EXPIRED), longRun('failed', RECENT)];
    wait(15_000);
    expect((await read()).states).toEqual({ 'Úloha 2': 'failed' });
  });

  it('remembers how a run ended also when the full history no longer reaches it', async () => {
    stub.live = [run(2, 'running')];
    stub.finished = [...many(1_000, EXPIRED), longRun('running', null)];
    await read();

    stub.live = [];
    stub.finished = [...many(1_000, EXPIRED), longRun('failed', RECENT)];
    wait(15_000);
    expect((await read()).states).toEqual({ 'Úloha 2': 'failed' });
    wait(FULL_READ_INTERVAL_MS);
    expect((await read()).states).toEqual({ 'Úloha 2': 'failed' });
    wait(FULL_READ_INTERVAL_MS);
    expect((await read()).states).toEqual({ 'Úloha 2': 'failed' });
  });

  it('stays readable when a run that was live is gone', async () => {
    stub.live = [run(2, 'running')];
    stub.finished = many(250, EXPIRED);
    await read();
    stub.live = [];
    wait(15_000);
    expect((await read()).states).toEqual({});
    wait(15_000);
    await read();
    expect(singleReads()).toBe(1);
  });

  it('reads everything again when more runs came than one short answer shows', async () => {
    stub.finished = many(250, OLD);
    await read();

    stub.finished = [
      ...Array.from({ length: 150 }, (_, index) =>
        run(3, 'succeeded', { id: `new-${String(index)}`, finishedAt: OLD }),
      ),
      run(2, 'failed'),
      ...stub.finished,
    ];
    wait(15_000);
    expect(await read()).toMatchObject({ states: { 'Úloha 2': 'failed' }, detail: null, pages: 2 });
    wait(15_000);
    expect(await read()).toMatchObject({ states: { 'Úloha 2': 'failed' }, detail: null, pages: 1 });
  });

  it('judges the same work by the run that ended last', async () => {
    stub.finished = [
      run(2, 'succeeded', { id: 'short', createdAt: OLD, finishedAt: OLD }),
      longRun('failed', RECENT),
    ];

    expect((await read()).states).toEqual({ 'Úloha 2': 'failed' });
  });
});
