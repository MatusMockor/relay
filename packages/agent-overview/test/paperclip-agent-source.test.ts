import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PaperclipConnection } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import { AGENT_ID, issueId, PaperclipStub } from './support/paperclip-stub';
import { EXPIRED, NOW, OLD, readSource, RECENT, statesByTitle } from './support/reading';

const sshFile = fileURLToPath(new URL('./support/ssh-stub.mjs', import.meta.url));

let stub: PaperclipStub;

const sourceWith = (
  connection: PaperclipConnection = { kind: 'direct', baseUrl: stub.url },
  webUrl: string | null = 'http://127.0.0.1:43100',
  file = sshFile,
) => new PaperclipAgentSource({ config: { connection, webUrl }, sshFile: file, now: () => NOW });

const run = (index: number, status: string, patch = {}) => ({
  id: `run-${String(index)}`,
  agentId: AGENT_ID,
  agentName: 'Robin',
  status,
  issueId: issueId(index),
  createdAt: RECENT,
  startedAt: RECENT,
  finishedAt: null,
  lastOutputAt: null,
  lastEventAt: null,
  execution: null,
  ...patch,
});

const card = (id: string, patch = {}) => ({
  id,
  sourceKind: 'approval',
  whyNow: 'Approval is pending a board decision.',
  subject: { id: `subject-${id}`, title: `Karta ${id}`, href: `/ACM/approvals/${id}` },
  relatedIssue: null,
  obligationKey: null,
  obligationLeadId: null,
  activityAt: RECENT,
  ...patch,
});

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
      detail: 'Robin',
      url: `http://127.0.0.1:43100/ACM/agents/${AGENT_ID}/runs/run-1`,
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

  it('finds a failure behind many newer runs and stops at the end of the window', async () => {
    const many = (count: number, createdAt: string) =>
      Array.from({ length: count }, (_, index) =>
        run(1, 'succeeded', { id: `${createdAt}-${String(index)}`, createdAt, finishedAt: OLD }),
      );
    const pages = () => stub.requests.filter((path) => path.endsWith('/heartbeat-runs')).length;
    const failure = run(2, 'failed', { createdAt: OLD, finishedAt: OLD });

    stub.finished = [...many(150, RECENT), failure, ...many(300, EXPIRED)];
    const found = await readSource(sourceWith());
    expect(statesByTitle(found.runs)).toEqual({ 'Úloha 2': 'failed' });
    expect(found.detail).toBeNull();
    expect(pages()).toBe(2);

    stub.finished = [...many(600, RECENT), failure];
    const cut = await readSource(sourceWith());
    expect(cut.runs).toEqual([]);
    expect(cut.detail).toBe('Zoznam je skrátený.');
    expect(pages()).toBe(7);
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
    expect(snapshot.runs[0]?.detail).toBe('Robin');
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

describe('PaperclipAgentSource over SSH', () => {
  let folder: string;

  const ssh = (host: string, servicePort = stub.port): PaperclipConnection => ({
    kind: 'ssh',
    target: { host, user: 'demo', port: 2222 },
    servicePort,
  });

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'relay-ssh-'));
    vi.stubEnv('SSH_STUB_LOG', join(folder, 'calls.log'));
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(folder, { recursive: true });
  });

  it('reads Paperclip through a fixed command and reuses connections', async () => {
    stub.live = [run(1, 'running')];
    const snapshot = await readSource(sourceWith(ssh('box.test')));
    expect(snapshot.status).toBe('ok');
    expect(statesByTitle(snapshot.runs)).toEqual({ 'Úloha 1': 'working' });
    expect([...stub.hosts]).toEqual([`127.0.0.1:${String(stub.port)}`]);
    const calls = (await readFile(join(folder, 'calls.log'), 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as string[]);
    expect(calls.length).toBeLessThanOrEqual(2);
    expect(calls[0]?.slice(-7)).toEqual([
      '-p',
      '2222',
      '--',
      'demo@box.test',
      'nc',
      '127.0.0.1',
      String(stub.port),
    ]);
    expect(calls[0]).toContain('BatchMode=yes');
  });

  it.each([
    ['locked.test', 'signInRequired', 'SSH server odmietol prihlásenie kľúčom.'],
    [
      'unknown.test',
      'signInRequired',
      'SSH server nie je overený. Pripoj sa naň raz cez Terminál.',
    ],
    ['down.test', 'offline', 'SSH server je nedostupný.'],
  ])('explains why %s cannot be used', async (host, status, detail) => {
    expect(await readSource(sourceWith(ssh(host)))).toMatchObject({ status, detail, runs: [] });
  });

  it('tells apart a stopped service from an unreachable server', async () => {
    const { port } = stub;
    await stub.stop();
    expect(await readSource(sourceWith(ssh('box.test', port)))).toMatchObject({
      status: 'offline',
      detail: 'Služba na SSH serveri neodpovedá.',
    });
  });

  it('says when ssh is not installed', async () => {
    const source = sourceWith(ssh('box.test'), null, join(folder, 'missing'));
    expect(await readSource(source)).toMatchObject({
      status: 'offline',
      detail: 'Na tomto počítači chýba program ssh.',
    });
  });
});
