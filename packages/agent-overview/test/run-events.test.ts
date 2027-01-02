import { afterEach, describe, expect, it } from 'vitest';
import { type AgentSource, HermesSession } from '../src';
import { PaperclipAgentSource } from '../src/paperclip/paperclip-agent-source';
import { hermesCredentials, hermesSource } from './support/hermes-source';
import { HermesStub } from './support/hermes-stub';
import { issueId, PaperclipStub } from './support/paperclip-stub';
import { card, run } from './support/paperclip-work';
import { NOW, readSource, RECENT } from './support/reading';
import { startT3Stub, t3SourceOf, thread } from './support/t3-source';

const eventsOf = async (source: AgentSource) =>
  (await readSource(source)).runs.map(({ events }) => events);

describe('the identity of what a run waits for or how it failed', () => {
  let close: () => Promise<void> = () => Promise.resolve();

  afterEach(() => close());

  const openPaperclip = async () => {
    const stub = await new PaperclipStub().start();
    close = () => stub.stop();
    const source = new PaperclipAgentSource({
      config: { connection: { kind: 'direct', baseUrl: stub.url }, webUrl: null },
      now: () => NOW,
    });
    return { stub, source };
  };

  const openHermes = async (rows: Parameters<HermesStub['gateway']['add']>[0]['rows']) => {
    const stub = await new HermesStub().start();
    stub.profiles.set('work', { displayName: 'Práca' });
    const live = stub.gateway.add({ id: 'live', profile: 'work', isLive: true, rows });
    const session = new HermesSession(hermesCredentials({ baseUrl: stub.url }));
    const source = hermesSource({ baseUrl: stub.url, session });
    close = () => {
      source.release();
      return stub.stop();
    };
    return { live, source };
  };

  it('is the same for a failed Paperclip run and for its card', async () => {
    const { stub, source } = await openPaperclip();
    stub.finished = [run(1, 'failed', { finishedAt: RECENT })];
    expect(await eventsOf(source)).toEqual([['run:run-1']]);

    stub.cards = [
      card('a', {
        sourceKind: 'failed_run',
        subject: { kind: 'run', id: 'run-1', title: 'Robin run failed' },
        relatedIssue: { id: issueId(1), title: 'Cenník' },
      }),
    ];
    expect(await eventsOf(source)).toEqual([['run:run-1']]);
  });

  it('tells requests of Paperclip apart, also an approval asked again', async () => {
    const { stub, source } = await openPaperclip();
    const asks = (sourceKind: string, kind: string, activityAt = RECENT) => {
      stub.cards = [
        card('a', { sourceKind, activityAt, subject: { kind, id: 'x1', title: 'Karta' } }),
      ];
      return eventsOf(source);
    };
    const first = await asks('approval', 'approval');
    const again = await asks('approval', 'approval', '2026-01-02T08:30:00.000Z');

    expect(first).toEqual([[`approval:x1:${RECENT}`]]);
    expect(again).not.toEqual(first);
    expect(await asks('issue_thread_interaction', 'interaction')).toEqual([['interaction:x1']]);
    expect(await asks('decision', 'decision')).toEqual([['decision:x1']]);
    expect(await asks('review', 'issue')).toEqual([[`review:x1:${RECENT}`]]);
    expect(await asks('review', 'issue', '2026-01-02T08:40:00.000Z')).toEqual([
      [`review:x1:${RECENT}`],
    ]);
  });

  it('is the id of the Hermes request', async () => {
    const { live, source } = await openHermes([{ role: 'user', text: 'Uprac' }]);
    const ask = (id: string) => {
      live.ask({
        kind: 'approval',
        prompt_id: id,
        description: 'Spustiť príkaz?',
        command: 'ls',
        choices: ['once', 'deny'],
      });
    };
    ask('p1');
    expect(await eventsOf(source)).toEqual([['request:approval:p1']]);

    live.settle('p1');
    ask('p2');
    expect(await eventsOf(source)).toEqual([['request:approval:p2']]);
  });

  it('is the moment of the failed Hermes turn', async () => {
    const failure = { role: 'user', text: '', display_kind: 'failed_turn' };
    const { source } = await openHermes([
      { role: 'user', text: 'Uprac' },
      { ...failure, timestamp: 1_767_340_000, display_metadata: { error: 'Model spadol' } },
    ]);
    expect(await eventsOf(source)).toEqual([['turn:1767340000']]);
  });

  it('is the failed T3 Code run, but nothing for a request it does not name', async () => {
    const stub = await startT3Stub();
    close = () => stub.stop();
    stub.environments.set('env-own', {
      label: 'own',
      status: 'reachable',
      threads: [
        thread('spadlo', 'failed', { latestRunId: 'r7' }),
        thread('čaká', 'waiting', { latestRunId: 'r8', waitingForInput: true }),
      ],
    });
    expect(await eventsOf(t3SourceOf(stub))).toEqual([['run:r7'], null]);
  });
});
