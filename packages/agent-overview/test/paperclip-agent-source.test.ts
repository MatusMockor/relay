import type { PaperclipConnection } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import { AGENT_ID, COMPANY_ID, issueId, PaperclipStub } from './support/paperclip-stub';
import { card, run } from './support/paperclip-work';
import { EXPIRED, NOW, OLD, readSource, RECENT, statesByTitle } from './support/reading';

let stub: PaperclipStub;

const sourceWith = (
  connection: PaperclipConnection = { kind: 'direct', baseUrl: stub.url },
  webUrl: string | null = 'http://127.0.0.1:43100',
) => new PaperclipAgentSource({ config: { connection, webUrl }, now: () => NOW });

beforeEach(async () => {
  stub = await new PaperclipStub().start();
});

afterEach(async () => {
  await stub.stop();
});

describe('PaperclipAgentSource', () => {
  it('reads an address with a trailing slash', async () => {
    const snapshot = await readSource(sourceWith({ kind: 'direct', baseUrl: `${stub.url}/` }));
    expect(snapshot.status).toBe('ok');
  });

  it('shows running, waiting, failed and finished work', async () => {
    stub.live = [
      run(1, 'running'),
      run(2, 'running', { execution: { phase: 'waiting_for_answer', recoveryOwner: null } }),
    ];
    stub.finished = [
      run(3, 'failed', { finishedAt: RECENT }),
      run(4, 'succeeded', { finishedAt: RECENT }),
      run(5, 'succeeded', { finishedAt: OLD }),
    ];
    stub.cards = [card('a')];
    const snapshot = await readSource(sourceWith());
    expect(snapshot.status).toBe('ok');
    expect(statesByTitle(snapshot.runs)).toEqual({
      'Karta a': 'needsMe',
      'Úloha 1': 'working',
      'Úloha 2': 'needsMe',
      'Úloha 3': 'failed',
      'Úloha 4': 'done',
    });
    expect(snapshot.runs.find((item) => item.title === 'Karta a')).toMatchObject({
      detail: 'Čaká na tvoje schválenie.',
      project: 'Acme Demo',
      url: 'http://127.0.0.1:43100/ACM/approvals/a',
    });
    expect(snapshot.runs.find((item) => item.title === 'Úloha 1')).toMatchObject({
      agent: 'Robin',
      detail: null,
      url: `http://127.0.0.1:43100/ACM/agents/${AGENT_ID}/runs/run-1`,
    });
  });

  it('links every row of a task to the work on it', async () => {
    const work = (index: number) => ({
      source: 'paperclip',
      companyId: COMPANY_ID,
      issueId: issueId(index),
    });
    stub.live = [run(1, 'running'), run(2, 'running', { issueId: null })];
    stub.finished = [run(3, 'failed', { finishedAt: RECENT })];
    stub.cards = [
      card('a', {
        sourceKind: 'review',
        subject: { kind: 'issue', id: issueId(4), title: 'Kontrola', href: null },
      }),
      card('b', { relatedIssue: { id: issueId(5), title: 'Otázka' } }),
      card('c', {
        subject: { kind: 'interaction', id: 'x', title: 'C', metadata: { issueId: issueId(6) } },
      }),
      card('d'),
    ];
    const { runs } = await readSource(sourceWith());
    expect(Object.fromEntries(runs.map((item) => [item.title, item.work]))).toEqual({
      'Úloha 1': work(1),
      'Beh bez úlohy': null,
      'Úloha 3': work(3),
      Kontrola: work(4),
      'Karta b': work(5),
      C: work(6),
      'Karta d': null,
    });
  });

  it('shows one row per duty and per piece of work', async () => {
    stub.live = [
      run(1, 'running', { execution: { phase: 'waiting_for_access', recoveryOwner: null } }),
    ];
    stub.finished = [
      run(2, 'failed', { id: 'older', createdAt: OLD, finishedAt: RECENT }),
      run(2, 'succeeded', { id: 'newer', finishedAt: RECENT }),
      run(3, 'failed', { id: 'reported', finishedAt: RECENT }),
    ];
    stub.cards = [
      card('lead', {
        obligationKey: 'k',
        obligationLeadId: 'lead',
        relatedIssue: { id: issueId(1) },
      }),
      card('copy', { obligationKey: 'k', obligationLeadId: 'lead' }),
      card('crash', {
        sourceKind: 'failed_run',
        subject: { id: 'reported', title: 'Pád', href: null },
      }),
    ];
    const { runs } = await readSource(sourceWith());
    expect(statesByTitle(runs)).toEqual({
      'Karta lead': 'needsMe',
      Pád: 'failed',
      'Úloha 2': 'done',
    });
    expect(runs).toHaveLength(3);
  });

  it('keeps a waiting request whose leading card is too old to show', async () => {
    const duty = { obligationKey: 'k', obligationLeadId: 'lead' };
    stub.cards = [
      card('lead', { ...duty, sourceKind: 'failed_run', activityAt: '2025-01-01T00:00:00.000Z' }),
      card('request', duty),
    ];
    const { runs } = await readSource(sourceWith());
    expect(statesByTitle(runs)).toEqual({ 'Karta request': 'needsMe' });
  });

  it('keeps a failure for 14 days unless newer work or a closed task replaced it', async () => {
    stub.finished = [
      run(1, 'failed', { createdAt: OLD, finishedAt: OLD }),
      run(2, 'timed_out', { createdAt: OLD, finishedAt: OLD }),
      run(3, 'failed', { createdAt: EXPIRED, finishedAt: EXPIRED }),
      run(4, 'failed', { id: 'first', createdAt: OLD, finishedAt: OLD }),
      run(4, 'succeeded', { id: 'second', finishedAt: RECENT }),
      run(5, 'failed', { finishedAt: RECENT }),
      run(6, 'failed', { finishedAt: RECENT }),
      run(7, 'succeeded', { finishedAt: RECENT }),
      run(8, 'scheduled_retry', { createdAt: OLD, startedAt: OLD }),
    ];
    stub.issueStatuses.set(issueId(5), 'done');
    stub.issueStatuses.set(issueId(6), 'cancelled');
    stub.issueStatuses.set(issueId(7), 'done');
    stub.cards = [
      card('nová', { sourceKind: 'failed_run', activityAt: OLD }),
      card('stará', { sourceKind: 'failed_run', activityAt: EXPIRED }),
      card('otázka', { activityAt: EXPIRED }),
    ];
    expect(statesByTitle((await readSource(sourceWith())).runs)).toEqual({
      'Karta nová': 'failed',
      'Karta otázka': 'needsMe',
      'Úloha 1': 'failed',
      'Úloha 2': 'failed',
      'Úloha 4': 'done',
      'Úloha 7': 'done',
    });
  });

  it('finds a failure behind many newer runs', async () => {
    const many = (count: number, createdAt: string) =>
      Array.from({ length: count }, (_, index) =>
        run(1, 'succeeded', { id: `${createdAt}-${String(index)}`, createdAt, finishedAt: OLD }),
      );
    const pages = () => stub.requests.filter((path) => path.endsWith('/heartbeat-runs')).length;
    const failure = run(2, 'failed', { createdAt: OLD, finishedAt: OLD });

    stub.finished = [...many(150, RECENT), failure, ...many(300, EXPIRED)];
    const found = await readSource(sourceWith());
    expect(statesByTitle(found.runs)).toEqual({ 'Úloha 2': 'failed' });
    expect(found).toMatchObject({ detail: null, limited: false });
    expect(pages()).toBe(1);

    stub.finished = [...many(1_000, RECENT), failure];
    const cut = await readSource(sourceWith());
    expect(cut.runs).toEqual([]);
    expect(cut).toMatchObject({ detail: 'Zoznam je skrátený.', limited: true });
    expect(pages()).toBe(2);
  });

  it.each([
    ['approval', 'needsMe'],
    ['decision', 'needsMe'],
    ['issue_thread_interaction', 'needsMe'],
    ['join_request', 'needsMe'],
    ['review', 'needsMe'],
    ['blocker_attention', 'needsMe'],
    ['budget_alert', 'needsMe'],
    ['failed_run', 'failed'],
    ['agent_error_alert', 'failed'],
    ['recovery_action', 'failed'],
  ])('shows a card of kind %s as %s', async (sourceKind, state) => {
    stub.cards = [card('a', { sourceKind })];
    expect(statesByTitle((await readSource(sourceWith())).runs)).toEqual({ 'Karta a': state });
  });

  it('shows a live run that only the board can recover as failed', async () => {
    stub.live = [
      run(1, 'running', { execution: { phase: 'recovery_needed', recoveryOwner: 'board' } }),
      run(2, 'running', { execution: { phase: 'reconnecting', recoveryOwner: 'agent' } }),
    ];
    expect(statesByTitle((await readSource(sourceWith())).runs)).toEqual({
      'Úloha 1': 'failed',
      'Úloha 2': 'working',
    });
  });

  it('dates a finished run by its end, not by its start', async () => {
    const finishedAt = '2026-01-02T08:30:00.000Z';
    stub.finished = [run(1, 'succeeded', { finishedAt }), run(2, 'failed', { finishedAt })];
    const { runs } = await readSource(sourceWith());
    expect(runs.map((item) => item.updatedAt)).toEqual([finishedAt, finishedAt]);
  });

  it('reads every page of waiting cards', async () => {
    stub.cardPageSize = 2;
    stub.cards = ['a', 'b', 'c', 'd', 'e'].map((id) => card(id));
    expect((await readSource(sourceWith())).runs).toHaveLength(5);
  });

  it('only sends GET requests and never copies agent settings', async () => {
    stub.finished = [run(1, 'succeeded', { agentName: undefined, finishedAt: RECENT })];
    const snapshot = await readSource(sourceWith());
    expect(stub.requests.every((request) => request.startsWith('GET /api/companies'))).toBe(true);
    expect(snapshot.runs[0]?.agent).toBe('Robin');
    expect(JSON.stringify(snapshot)).not.toContain('hidden');
  });

  it('offers no link without a web address or for a foreign one', async () => {
    stub.cards = [card('a'), card('b', { subject: { title: 'B', href: '//evil.test/x' } })];
    const withoutWeb = await readSource(sourceWith(undefined, null));
    const withWeb = await readSource(sourceWith());
    expect(withoutWeb.runs.map((item) => item.url)).toEqual([null, null]);
    expect(withWeb.runs.map((item) => item.url)).toEqual([
      'http://127.0.0.1:43100/ACM/approvals/a',
      null,
    ]);
  });

  it.each([
    [401, 'signInRequired'],
    [403, 'signInRequired'],
    [302, 'offline'],
    [500, 'offline'],
  ])('maps HTTP %i to %s', async (status, expected) => {
    stub.status = status;
    expect((await readSource(sourceWith())).status).toBe(expected);
  });

  it('is offline when the reply has an unknown shape', async () => {
    stub.companies = { unexpected: true };
    expect(await readSource(sourceWith())).toMatchObject({
      status: 'offline',
      detail: 'Paperclip poslal odpoveď, ktorej Relay nerozumie.',
    });
  });
});
