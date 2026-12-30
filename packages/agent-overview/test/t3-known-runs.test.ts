import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NOW, readSource, RECENT, statesByTitle } from './support/reading';
import { credentialsFor, startT3Stub, t3SourceOf, thread } from './support/t3-source';
import type { T3Stub } from './support/t3-stub';

let stub: T3Stub;

beforeEach(async () => {
  stub = await startT3Stub();
});

afterEach(async () => {
  await stub.stop();
});

describe('T3AgentSource with finish times and linked machines', () => {
  it('keeps the time a run finished when its thread changes later', async () => {
    const source = t3SourceOf(stub);
    const later = '2026-01-02T08:45:00.000Z';
    const finish = (updatedAt: string, latestRunId: string | null) => {
      stub.environments.set('env-own', {
        label: 'own',
        status: 'reachable',
        threads: [thread('hotové', 'completed', { updatedAt, latestRunId })],
      });
    };
    const finishedAt = async () => (await readSource(source)).runs[0]?.updatedAt;

    finish(RECENT, 'run-1');
    expect(await finishedAt()).toBe(RECENT);
    finish(later, 'run-1');
    expect(await finishedAt()).toBe(RECENT);
    finish(later, 'run-2');
    expect(await finishedAt()).toBe(later);
  });

  it('forgets the finish times of a removed machine', async () => {
    const source = t3SourceOf(stub);
    const later = '2026-01-02T08:45:00.000Z';
    const link = (updatedAt: string) => {
      stub.environments.set('env-mac', {
        label: 'Notebook',
        status: 'reachable',
        threads: [thread('na notebooku', 'completed', { updatedAt, latestRunId: 'run-1' })],
      });
    };
    const finishedAt = async () =>
      (await readSource(source)).runs.find(({ title }) => title === 'na notebooku')?.updatedAt;

    link(RECENT);
    expect(await finishedAt()).toBe(RECENT);
    link(later);
    expect(await finishedAt()).toBe(RECENT);
    stub.environments.delete('env-mac');
    expect(await finishedAt()).toBeUndefined();
    link(later);
    expect(await finishedAt()).toBe(later);
  });

  it('trusts the newest time when T3 Code does not name the run', async () => {
    const source = t3SourceOf(stub);
    await readSource(source);
    stub.environments.set('env-own', {
      label: 'own',
      status: 'reachable',
      threads: [thread('hotové', 'completed', { updatedAt: '2026-01-02T08:45:00.000Z' })],
    });
    expect((await readSource(source)).runs[0]?.updatedAt).toBe('2026-01-02T08:45:00.000Z');
  });

  it('reads linked machines and names the ones that did not answer', async () => {
    stub.environments.set('env-mac', {
      label: 'Notebook',
      status: 'reachable',
      threads: [thread('na notebooku', 'running')],
    });
    stub.environments.set('env-off', { label: 'Vypnutý', status: 'unreachable', threads: [] });
    stub.environments.set('env-bad', {
      label: 'Pokazený',
      status: 'reachable',
      threads: [],
      failure: 'orchestration_error',
    });
    const snapshot = await readSource(t3SourceOf(stub));
    expect(snapshot.status).toBe('ok');
    expect(snapshot.runs.find((run) => run.title === 'na notebooku')).toMatchObject({
      machine: 'Notebook',
      url: 'https://t3.example.test/threads/env-mac/mcp%3Alaunch%3Ana%20notebooku',
    });
    expect(snapshot.detail).toBe('Nedostupné stroje: Vypnutý, Pokazený.');
    expect(stub.calls.some((call) => call.input.environmentId === 'env-off')).toBe(false);
  });

  it('keeps the last known runs of a machine that went offline and marks them as old', async () => {
    let now = NOW;
    const source = t3SourceOf(stub, credentialsFor(stub), () => now);
    const link = (status: string, failure?: string) => {
      stub.environments.set('env-mac', {
        label: 'Notebook',
        status,
        threads: [
          thread('otázka', 'waiting', { waitingForInput: true }),
          thread('chyba', 'failed'),
          thread('hotovo', 'completed'),
        ],
        ...(failure === undefined ? {} : { failure }),
      });
    };
    const notebook = async () => {
      const { status, detail, runs } = await readSource(source);
      const known = runs.filter(({ machine }) => machine === 'Notebook');
      return {
        status,
        detail,
        states: statesByTitle(known),
        since: [...new Set(known.map(({ outdatedSince }) => outdatedSince))],
      };
    };
    const states = { otázka: 'needsMe', chyba: 'failed', hotovo: 'done' };

    link('reachable');
    expect(await notebook()).toEqual({ status: 'ok', detail: null, states, since: [undefined] });

    const old = {
      status: 'ok',
      detail: 'Nedostupné stroje: Notebook.',
      states,
      since: [NOW.toISOString()],
    };
    now = new Date('2026-01-02T10:00:00.000Z');
    link('unreachable');
    expect(await notebook()).toEqual(old);
    link('reachable', 'orchestration_error');
    expect(await notebook()).toEqual(old);

    now = new Date('2026-01-05T10:00:00.000Z');
    expect((await notebook()).states).toEqual({ otázka: 'needsMe', chyba: 'failed' });

    now = new Date('2026-01-16T10:00:00.000Z');
    expect((await notebook()).states).toEqual({ otázka: 'needsMe' });

    now = NOW;
    link('reachable');
    expect((await notebook()).since).toEqual([undefined]);

    stub.environments.delete('env-mac');
    expect((await notebook()).states).toEqual({});
    link('unreachable');
    expect((await notebook()).states).toEqual({});
  });
});
