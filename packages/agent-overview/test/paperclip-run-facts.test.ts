import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import { ALEX_ID } from './support/paperclip-board/paperclip-board';
import { issueId, PaperclipStub } from './support/paperclip-stub';
import { card, run } from './support/paperclip-work';
import { NOW, OLD, readSource, RECENT } from './support/reading';

const EXPIRES = '2026-01-02T12:05:00.000Z';

let stub: PaperclipStub;

const read = () =>
  readSource(
    new PaperclipAgentSource({
      config: { connection: { kind: 'direct', baseUrl: stub.url }, webUrl: null },
      now: () => NOW,
    }),
  );

const only = async () => {
  const { runs } = await read();
  expect(runs).toHaveLength(1);
  return runs[0];
};

const silence = (level: string, silenceStartedAt: string | null = OLD) => ({
  outputSilence: { level, silenceStartedAt, silenceAgeMs: 1, snoozedUntil: null },
});

beforeEach(async () => {
  stub = await new PaperclipStub().start();
});

afterEach(async () => {
  await stub.stop();
});

describe('what a waiting Paperclip row says', () => {
  const question = {
    kind: 'questions',
    questionCount: 1,
    firstQuestionText: 'Ktorú farbu\n použiť?',
    images: [],
  };

  it.each([
    ['review', { kind: 'generic', summaryExcerpt: 'Názov' }, 'review', null],
    [
      'approval',
      { kind: 'approval', summaryExcerpt: 'Nová licencia' },
      'approval',
      'Nová licencia',
    ],
    ['issue_thread_interaction', question, 'question', 'Ktorú farbu použiť?'],
    [
      'issue_thread_interaction',
      { kind: 'confirmation', promptExcerpt: 'Poslať ponuku?' },
      'confirmation',
      'Poslať ponuku?',
    ],
    [
      'issue_thread_interaction',
      { kind: 'plan_approval', planTitle: 'Plán webu', summaryExcerpt: 'Krok 1' },
      'confirmation',
      'Plán webu',
    ],
    [
      'issue_thread_interaction',
      { kind: 'item_verdicts', itemCount: 2, promptExcerpt: 'Posúď texty' },
      'confirmation',
      'Posúď texty',
    ],
    [
      'decision',
      { kind: 'generic', summaryExcerpt: 'Vyber dodávateľa' },
      'question',
      'Vyber dodávateľa',
    ],
    ['budget_alert', null, 'other', 'Rozpočet vyžaduje pozornosť.'],
    ['approval', { kind: 7 }, 'approval', null],
  ])('reads a card of kind %s with %o', async (sourceKind, detail, kind, text) => {
    stub.cards = [card('a', { sourceKind, whyNow: null, detail })];
    expect(await only()).toMatchObject({ state: 'needsMe', need: { kind, text, expiresAt: null } });
  });

  it('names the task instead of the English label of a question', async () => {
    stub.cards = [
      card('a', {
        sourceKind: 'issue_thread_interaction',
        subject: { kind: 'interaction', id: 'x', title: 'Questions need answers', href: null },
        relatedIssue: { id: issueId(1), title: 'Nový web' },
      }),
    ];
    expect((await only())?.title).toBe('Nový web');
  });

  it('passes on the deadline and the urgency the server sent', async () => {
    stub.cards = [
      card('calm', { severity: 'medium', decideBy: 'whenever' }),
      card('high', { severity: 'high', expiresAt: EXPIRES }),
      card('today', { severity: 'medium', decideBy: 'today' }),
      card('late', { severity: 'low', decideBy: '2026-01-01' }),
      card('later', { severity: 'low', decideBy: '2026-01-09' }),
      card('broken', { sourceKind: 'failed_run', severity: 'high' }),
    ];
    const { runs } = await read();
    expect(runs.map(({ urgent }) => urgent)).toEqual([false, true, true, true, false, false]);
    expect(runs.map(({ need }) => need?.expiresAt ?? null)).toEqual([
      null,
      EXPIRES,
      null,
      null,
      null,
      null,
    ]);
    expect(runs.at(-1)?.need).toBeNull();
  });

  it('names the agent only when it is certain', async () => {
    const related = (index: number, assigneeAgentId: string | null = null) => ({
      relatedIssue: { id: issueId(index), title: 'Úloha', metadata: { assigneeAgentId } },
    });
    stub.finished = [
      run(2, 'succeeded', { createdAt: OLD, finishedAt: OLD }),
      run(3, 'succeeded', { id: 'a', createdAt: OLD, finishedAt: OLD }),
      run(3, 'succeeded', { id: 'b', agentId: ALEX_ID, createdAt: OLD, finishedAt: OLD }),
    ];
    stub.cards = [
      card('origin', { originAgentName: 'Kim' }),
      card('assignee', related(1, ALEX_ID)),
      card('runner', related(2)),
      card('two', related(3)),
      card('crash', { sourceKind: 'failed_run', detail: { kind: 'failed_run', agentName: 'Sam' } }),
      card('nobody'),
    ];
    const { runs } = await read();
    expect(runs.map(({ agent }) => agent)).toEqual(['Kim', 'Alex', 'Robin', null, 'Sam', null]);
  });

  it.each([
    ['waiting_for_answer', 'question'],
    ['waiting_for_access', 'permission'],
  ])('tells what a run in the phase %s needs', async (phase, kind) => {
    stub.live = [run(1, 'running', { execution: { phase, recoveryOwner: null } })];
    expect(await only()).toMatchObject({
      state: 'needsMe',
      agent: 'Robin',
      need: { kind, text: null, expiresAt: null },
    });
  });
});

describe('what a working Paperclip row says', () => {
  it.each(['suspicious', 'critical'])('shows silence of the level %s', async (level) => {
    stub.live = [run(1, 'running', silence(level))];
    expect(await only()).toMatchObject({ state: 'working', quiet: { since: OLD, level } });
  });

  it.each([
    silence('ok'),
    silence('snoozed'),
    silence('not_applicable'),
    silence('critical', null),
    { outputSilence: 'odd' },
    {},
  ])('stays calm about %o', async (patch) => {
    stub.live = [run(1, 'running', patch)];
    expect(await only()).toMatchObject({ state: 'working', quiet: null });
  });

  it('counts attempts from the second one and dates the start', async () => {
    stub.live = [
      run(1, 'running', { continuationAttempt: 0 }),
      run(2, 'running', { continuationAttempt: 1 }),
      run(3, 'running', { continuationAttempt: 3, startedAt: OLD }),
      run(4, 'queued', { startedAt: null }),
    ];
    const { runs } = await read();
    expect(runs.map(({ attempt }) => attempt)).toEqual([null, null, 3, null]);
    expect(runs.map(({ startedAt }) => startedAt)).toEqual([RECENT, RECENT, OLD, null]);
    expect(runs.at(-1)?.detail).toBe('V poradí');
  });

  it('says when the service sent only the newest runs', async () => {
    stub.live = Array.from({ length: 49 }, (_, index) => run(index + 1, 'running'));
    expect((await read()).limited).toBe(false);
    stub.live.push(run(50, 'running'));
    expect((await read()).limited).toBe(true);
  });

  it('says when there are more waiting cards than it reads', async () => {
    stub.cardPageSize = 1;
    stub.cards = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => card(id));
    expect(await read()).toMatchObject({ limited: true, detail: 'Zoznam je skrátený.' });
  });
});

describe('what an ended Paperclip row says', () => {
  it.each([
    ['succeeded', 'in_progress', 'finished'],
    ['cancelled', 'in_progress', 'stopped'],
    ['interrupted', 'in_progress', 'interrupted'],
    ['succeeded', 'cancelled', 'cancelled'],
    ['cancelled', 'done', 'finished'],
    ['scheduled_retry', 'cancelled', 'cancelled'],
  ])('splits a run that %s on a task %s', async (status, issueStatus, ending) => {
    stub.finished = [run(1, status, { finishedAt: RECENT })];
    stub.issueStatuses.set(issueId(1), issueStatus);
    expect(await only()).toMatchObject({ state: 'done', ending, detail: null, agent: 'Robin' });
  });

  it('gives the reason of a failure without the name of the agent', async () => {
    stub.finished = [
      run(1, 'timed_out', { finishedAt: RECENT }),
      run(2, 'failed', { finishedAt: RECENT, error: `Kvóta\n je  vyčerpaná ${'x'.repeat(900)}` }),
      run(3, 'failed', { finishedAt: RECENT }),
    ];
    stub.cards = [
      card('crash', {
        sourceKind: 'failed_run',
        detail: { kind: 'failed_run', agentName: 'Robin', failureReasonExcerpt: 'Došla pamäť' },
      }),
    ];
    const { runs } = await read();
    const [crash, late, quota, silent] = runs;
    expect(runs.every(({ state, ending }) => state === 'failed' && ending === null)).toBe(true);
    expect([crash?.detail, late?.detail, silent?.detail]).toEqual([
      'Došla pamäť',
      'Vypršal čas',
      null,
    ]);
    expect(quota?.detail).toMatch(/^Kvóta je vyčerpaná x+…$/);
    expect(quota?.detail).toHaveLength(500);
  });
});

describe('the code of a Paperclip row', () => {
  it('comes from the task and never from the address', async () => {
    stub.live = [run(1, 'running'), run(9, 'running', { issueId: null })];
    stub.finished = [run(2, 'succeeded', { finishedAt: RECENT })];
    stub.cards = [
      card('review', {
        sourceKind: 'review',
        subject: {
          kind: 'issue',
          id: issueId(3),
          identifier: 'ACM-3',
          title: 'Ponuka',
          href: '/ACM/issues/ACM-99',
        },
      }),
      card('question', {
        sourceKind: 'issue_thread_interaction',
        subject: { kind: 'interaction', id: 'question', title: 'Otázka', identifier: null },
        relatedIssue: { id: issueId(4), title: 'Web', identifier: 'ACM-4' },
      }),
      card('budget', { sourceKind: 'budget_alert', subject: { href: '/ACM/issues/ACM-98' } }),
    ];
    const { runs } = await read();
    expect(Object.fromEntries(runs.map(({ id, code }) => [id.split('/').at(-1), code]))).toEqual({
      review: 'ACM-3',
      question: 'ACM-4',
      budget: null,
      'run-1': 'ACM-1',
      'run-9': null,
      'run-2': 'ACM-2',
    });
  });
});
