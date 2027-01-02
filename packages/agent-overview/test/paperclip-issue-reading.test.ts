import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import { ISSUES_FULL_INTERVAL_MS } from '../src/paperclip/paperclip-issue-book';
import { issueId, PaperclipStub } from './support/paperclip-stub';
import { run as anyRun } from './support/paperclip-work';
import { NOW, readSource, RECENT, statesByTitle } from './support/reading';

const run = (index: number, status: string) => anyRun(index, status, { finishedAt: RECENT });

describe('the tasks behind the listed Paperclip runs', () => {
  let stub: PaperclipStub;
  let now: Date;
  let source: PaperclipAgentSource;

  const asked = (resource: string): number =>
    stub.requests.filter((path) => path.endsWith(resource)).length;
  const read = async () => statesByTitle((await readSource(source)).runs);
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

  it('never make Paperclip resolve the recovery of a closed task', async () => {
    stub.finished = [run(2, 'failed'), run(3, 'succeeded')];
    stub.recoveringIssues.add(issueId(2)).add(issueId(3));
    await read();
    stub.issueStatuses.set(issueId(2), 'cancelled').set(issueId(3), 'done');
    wait(15_000);
    expect(await read()).toEqual({ 'Úloha 3': 'done' });
    wait(ISSUES_FULL_INTERVAL_MS);
    expect(await read()).toEqual({ 'Úloha 3': 'done' });
    expect(stub.resolvedByReading).toEqual([]);
  });

  it('are searched only when a closed one is not known yet', async () => {
    stub.finished = [run(2, 'succeeded'), run(3, 'succeeded')];
    await read();
    expect(asked('/search')).toBe(0);
    stub.issueStatuses.set(issueId(3), 'done');
    for (let turn = 0; turn < 3; turn += 1) {
      wait(15_000);
      await read();
    }
    expect(asked('/search')).toBe(1);
    expect(asked('/issues')).toBe(4);
  });

  it('show a closed task that was opened again', async () => {
    stub.finished = [run(2, 'failed')];
    stub.issueStatuses.set(issueId(2), 'done');
    expect(await read()).toEqual({});
    stub.issueStatuses.set(issueId(2), 'todo');
    wait(15_000);
    expect(await read()).toEqual({ 'Úloha 2': 'failed' });
  });

  it('keep their last known state while the search of Paperclip is busy', async () => {
    stub.finished = [run(2, 'failed'), run(3, 'succeeded')];
    stub.issueStatuses.set(issueId(2), 'done').set(issueId(3), 'done');
    expect(await read()).toEqual({ 'Úloha 3': 'done' });
    stub.searchStatus = 429;
    wait(ISSUES_FULL_INTERVAL_MS);
    expect(await read()).toEqual({ 'Úloha 3': 'done' });
  });

  it('keep a known closed task that many newer ones pushed out of the search', async () => {
    stub.finished = [run(3, 'succeeded')];
    stub.issueStatuses.set(issueId(3), 'cancelled');
    const before = await read();
    Array.from({ length: 300 }, (_, index) => issueId(1_000 + index)).forEach((id) => {
      stub.changedIssues.push(id);
      stub.issueStatuses.set(id, 'done');
    });
    wait(ISSUES_FULL_INTERVAL_MS);
    expect(await read()).toEqual(before);
    const searches = asked('/search');
    wait(15_000);
    expect(await read()).toEqual(before);
    expect(asked('/search')).toBe(searches);
  });

  const crowd = () => {
    Array.from({ length: 300 }, (_, index) => issueId(1_000 + index)).forEach((id) => {
      stub.changedIssues.push(id);
      stub.issueStatuses.set(id, 'done');
    });
  };

  it('are not called failed while the search did not reach them', async () => {
    crowd();
    stub.finished = [run(2, 'failed'), run(3, 'succeeded')];
    stub.issueStatuses.set(issueId(2), 'done').set(issueId(3), 'done');
    const unsure = { limited: true, detail: 'Zoznam je skrátený.', runs: [{ state: 'done' }] };
    expect(await readSource(source)).toMatchObject(unsure);
    const searches = asked('/search');
    wait(15_000);
    expect(await readSource(source)).toMatchObject(unsure);
    expect(asked('/search')).toBe(searches);

    stub.issueStatuses.set(issueId(2), 'todo').set(issueId(3), 'todo');
    wait(15_000);
    expect(await readSource(source)).toMatchObject({
      limited: false,
      runs: [{ state: 'failed' }, { state: 'done' }],
    });
  });

  it('are not called failed by what was known before they left the open ones', async () => {
    stub.finished = [run(2, 'failed')];
    expect(await read()).toEqual({ 'Úloha 2': 'failed' });
    crowd();
    stub.issueStatuses.set(issueId(2), 'done');
    wait(15_000);
    expect(await readSource(source)).toMatchObject({ limited: true, runs: [] });
    wait(ISSUES_FULL_INTERVAL_MS);
    expect(await readSource(source)).toMatchObject({ limited: true, runs: [] });
    wait(15_000);
    expect(await readSource(source)).toMatchObject({ limited: true, runs: [] });
  });

  it('stay unknown in a long list until the busy search answers', async () => {
    Array.from({ length: 150 }, (_, index) => issueId(2_000 + index)).forEach((id) => {
      stub.changedIssues.push(id);
    });
    stub.finished = [run(2, 'failed'), run(3, 'failed')];
    expect(await read()).toEqual({ 'Úloha 2': 'failed', 'Úloha 3': 'failed' });
    stub.issueStatuses.set(issueId(2), 'done').set(issueId(3), 'done');
    stub.searchStatus = 429;
    wait(ISSUES_FULL_INTERVAL_MS);
    for (let turn = 0; turn < 3; turn += 1) {
      expect(await readSource(source)).toMatchObject({ limited: true, runs: [] });
      wait(15_000);
    }
    stub.searchStatus = 200;
    stub.issueStatuses.set(issueId(3), 'todo');
    for (let turn = 0; turn < 2; turn += 1) {
      expect(await readSource(source)).toMatchObject({
        limited: false,
        runs: [{ title: 'Úloha 3', state: 'failed' }],
      });
      wait(15_000);
    }
  });

  it('are certain again once a complete search does not know them', async () => {
    stub.finished = [run(2, 'failed')];
    stub.issueStatuses.set(issueId(2), 'hidden');
    stub.searchStatus = 429;
    expect(await readSource(source)).toMatchObject({ limited: true, runs: [] });
    stub.searchStatus = 200;
    for (let turn = 0; turn < 2; turn += 1) {
      wait(15_000);
      expect(await readSource(source)).toMatchObject({
        limited: false,
        runs: [{ state: 'failed' }],
      });
    }
  });

  it('are not called failed while the search of Paperclip is busy', async () => {
    stub.finished = [run(2, 'failed')];
    stub.issueStatuses.set(issueId(2), 'done');
    stub.searchStatus = 429;
    expect(await readSource(source)).toMatchObject({ limited: true, runs: [] });
    stub.searchStatus = 200;
    wait(15_000);
    expect(await readSource(source)).toMatchObject({ limited: false, runs: [] });
  });
});
