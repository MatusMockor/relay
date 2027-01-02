import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import { ALEX_ID } from './support/paperclip-board/paperclip-board';
import { AGENT_ID, issueId, PaperclipStub } from './support/paperclip-stub';
import { card, run } from './support/paperclip-work';
import { NOW, OLD, readSource, RECENT } from './support/reading';

let stub: PaperclipStub;

const rows = async () => {
  const source = new PaperclipAgentSource({
    config: { connection: { kind: 'direct', baseUrl: stub.url }, webUrl: null },
    now: () => NOW,
  });
  return (await readSource(source)).runs;
};

const about = (index: number) => ({
  relatedIssue: { id: issueId(index), title: `Úloha ${String(index)}` },
});
const issueCard = (id: string, sourceKind: string, index: number, patch = {}) =>
  card(id, {
    sourceKind,
    subject: { kind: 'issue', id: issueId(index), title: `Úloha ${String(index)}` },
    ...patch,
  });
const ended = (index: number, status: string, patch = {}) =>
  run(index, status, { finishedAt: RECENT, ...patch });

beforeEach(async () => {
  stub = await new PaperclipStub().start();
});

afterEach(async () => {
  await stub.stop();
});

describe('one Paperclip task in the list', () => {
  it('is one row when it waits for a review after a finished run', async () => {
    stub.finished = [ended(1, 'succeeded')];
    stub.cards = [issueCard('review', 'review', 1)];
    expect(await rows()).toMatchObject([
      { title: 'Úloha 1', state: 'needsMe', need: { kind: 'review' }, ending: null },
    ]);
  });

  it('is one failed row with the reason of the run', async () => {
    stub.finished = [ended(1, 'failed', { error: 'Process exited with code 3' })];
    stub.cards = [
      card('recovery', { sourceKind: 'recovery_action', ...about(1) }),
      card('agent', {
        sourceKind: 'agent_error_alert',
        subject: { kind: 'agent', id: AGENT_ID, title: 'Robin' },
      }),
    ];
    expect(await rows()).toMatchObject([
      { title: 'Úloha 1', state: 'failed', detail: 'Process exited with code 3', agent: 'Robin' },
    ]);
  });

  it('keeps the error of an agent no failed task explains', async () => {
    stub.finished = [ended(1, 'failed')];
    stub.cards = [
      card('agent', {
        sourceKind: 'agent_error_alert',
        subject: { kind: 'agent', id: ALEX_ID, title: 'Alex' },
      }),
    ];
    expect((await rows()).map(({ title, state }) => [title, state])).toEqual([
      ['Alex', 'failed'],
      ['Úloha 1', 'failed'],
    ]);
  });

  it.each([
    ['recovery_action', 'in_progress'],
    ['blocker_attention', 'blocked'],
  ])('is stopped and not failed when the owner stopped it (%s)', async (sourceKind, status) => {
    stub.finished = [ended(1, 'cancelled')];
    stub.issueStatuses.set(issueId(1), status);
    stub.cards = [card('held', { sourceKind, ...about(1) })];
    expect(await rows()).toMatchObject([{ state: 'done', ending: 'stopped', detail: null }]);
  });

  it('stays failed after Paperclip blocked it', async () => {
    stub.finished = [ended(1, 'timed_out')];
    stub.issueStatuses.set(issueId(1), 'blocked');
    stub.cards = [issueCard('blocked', 'blocker_attention', 1)];
    expect(await rows()).toMatchObject([{ state: 'failed', detail: 'Vypršal čas' }]);
  });

  it('waits for the owner when it is blocked after a finished run', async () => {
    stub.finished = [ended(1, 'succeeded'), ended(2, 'succeeded')];
    stub.issueStatuses.set(issueId(1), 'blocked').set(issueId(2), 'blocked');
    stub.cards = [
      issueCard('blocked', 'blocker_attention', 1, {
        whyNow: 'Blocks 0 tasks and needs human attention.',
      }),
    ];
    expect(await rows()).toMatchObject([
      {
        title: 'Úloha 1',
        state: 'needsMe',
        need: { kind: 'other', text: 'Úloha je zablokovaná, vyžaduje pozornosť človeka.' },
      },
      {
        title: 'Úloha 2',
        state: 'needsMe',
        ending: null,
        need: { kind: 'other', text: 'Úloha je zablokovaná.' },
      },
    ]);
  });

  it('does not wait for the owner while another task moves it on', async () => {
    stub.finished = [ended(1, 'succeeded')];
    stub.issueStatuses.set(issueId(1), 'blocked');
    stub.blockerAttention = { state: 'covered', blockingTreeLive: true };
    expect(await rows()).toMatchObject([{ state: 'done', ending: 'finished' }]);
  });

  it('names, codes and opens the same task when one blocks another', async () => {
    stub.cards = [
      card('blocker', {
        sourceKind: 'blocker_attention',
        subject: { kind: 'issue', id: issueId(2), title: 'Zmluva', identifier: 'ACM-2' },
        relatedIssue: { id: issueId(1), title: 'Nový web', identifier: 'ACM-1' },
      }),
      card('run', {
        sourceKind: 'failed_run',
        subject: { kind: 'run', id: 'crash', title: 'Robin failed', identifier: 'RUN-7' },
        relatedIssue: { id: issueId(3), title: 'Faktúry', identifier: 'ACM-3' },
      }),
    ];
    expect(await rows()).toMatchObject([
      { title: 'Zmluva', name: 'Zmluva', code: 'ACM-2', work: { issueId: issueId(2) } },
      { title: 'Faktúry', name: 'Faktúry', code: 'ACM-3', work: { issueId: issueId(3) } },
    ]);
  });

  it('works when a newer run replaced a failure', async () => {
    stub.live = [run(1, 'running', { id: 'again', agentId: ALEX_ID, agentName: 'Alex' })];
    stub.finished = [ended(1, 'failed')];
    stub.cards = [card('crash', { sourceKind: 'failed_run', ...about(1) })];
    expect(await rows()).toMatchObject([{ state: 'working', agent: 'Alex' }]);
  });

  it('waits for the owner even while it works', async () => {
    stub.live = [run(1, 'running')];
    stub.cards = [
      card('calm', { sourceKind: 'review', severity: 'medium', ...about(1) }),
      card('soon', { sourceKind: 'approval', severity: 'high', ...about(1) }),
    ];
    expect(await rows()).toMatchObject([{ state: 'needsMe', need: { kind: 'approval' } }]);
  });

  it('shows the most silent one of its working runs', async () => {
    const silence = { outputSilence: { level: 'critical', silenceStartedAt: OLD } };
    stub.live = [run(1, 'running'), run(1, 'running', { id: 'silent', ...silence })];
    expect(await rows()).toMatchObject([{ state: 'working', quiet: { level: 'critical' } }]);
  });

  it('ignores a run Paperclip refused before it started', async () => {
    stub.finished = [
      ended(1, 'failed', { createdAt: OLD }),
      ended(1, 'cancelled', {
        id: 'refused',
        startedAt: null,
        errorCode: 'execution_reconciliation_required',
      }),
    ];
    expect(await rows()).toMatchObject([{ state: 'failed' }]);
  });

  it('never joins different tasks or work without a task', async () => {
    const same = { title: 'Rovnaký názov' };
    stub.live = [run(8, 'running', { issueId: null }), run(9, 'running', { issueId: null })];
    stub.finished = [ended(1, 'failed'), ended(2, 'failed'), ended(3, 'succeeded')];
    stub.cards = [
      card('a', { ...about(4), subject: same }),
      card('b', { ...about(5), subject: same }),
      card('c', { subject: same }),
      card('d', { subject: same }),
    ];
    expect((await rows()).map(({ state }) => state)).toEqual([
      ...Array.from({ length: 4 }, () => 'needsMe'),
      'working',
      'working',
      'failed',
      'failed',
      'done',
    ]);
  });
});
