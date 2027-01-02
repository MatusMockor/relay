// @vitest-environment jsdom
import type { AgentOverview, AgentRun, AgentRunState } from '@relay/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { newsKeys } from '../src/features/next/news/last-check';
import {
  LAST_CHECK_KEY,
  noteLook,
  noteReading,
  reloadLastCheck,
  useLastCheckStore,
} from '../src/features/next/news/last-check-store';
import { newsWords } from '../src/features/next/news/news-words';
import { agentRun, agentSnapshot, outdated } from './support/agent-bridge';

const EVENING = new Date(2027, 0, 1, 18, 0);
const MORNING = new Date(2027, 0, 2, 7, 30);

const run = (
  id: string,
  state: AgentRunState,
  at: Date = EVENING,
  source: AgentRun['source'] = 'paperclip',
): AgentRun =>
  agentRun({ source, id, state, title: `Tajný názov ${id}`, updatedAt: at.toISOString() });

const read = (at: Date, ...runs: AgentRun[]): AgentOverview => [
  agentSnapshot({ source: 'paperclip', runs, checkedAt: at.toISOString() }),
];

const news = (overview: AgentOverview) => [
  ...newsKeys(useLastCheckStore.getState().check, overview),
];

const look = (overview: AgentOverview, at: Date) => {
  noteReading(overview, at);
  noteLook(overview, at);
  return news(overview);
};

describe('what came since the last check', () => {
  afterEach(() => {
    window.localStorage.clear();
    reloadLastCheck();
  });

  it('says nothing on the first start', () => {
    expect(news(read(EVENING, run('a', 'needsMe')))).toEqual([]);
    expect(look(read(EVENING, run('a', 'needsMe')), EVENING)).toEqual([]);
    expect(look(read(EVENING, run('a', 'needsMe'), run('b', 'failed')), EVENING)).toEqual([]);
  });

  it('names what changed overnight, also after a restart and until the next check', () => {
    look(read(EVENING, run('old', 'needsMe'), run('busy', 'working')), EVENING);
    reloadLastCheck();
    const morning = read(
      MORNING,
      run('old', 'needsMe'),
      run('busy', 'failed', MORNING),
      run('new', 'needsMe', MORNING),
    );

    expect(look(morning, MORNING)).toEqual(['paperclip:busy', 'paperclip:new']);
    const soon = new Date(MORNING.getTime() + 10 * 60_000);
    expect(look(morning, soon)).toEqual(['paperclip:busy', 'paperclip:new']);
    expect(look(morning, new Date(soon.getTime() + 61 * 60_000))).toEqual([]);
  });

  it('notices a run that was answered and waits again', () => {
    look(read(EVENING, run('task', 'needsMe')), EVENING);
    noteReading(read(EVENING, run('task', 'working')), EVENING);

    expect(look(read(MORNING, run('task', 'needsMe', MORNING)), MORNING)).toEqual([
      'paperclip:task',
    ]);
  });

  it('claims nothing about a source that does not answer and remembers it over the outage', () => {
    look(read(EVENING, run('old', 'needsMe')), EVENING);
    const offline = read(EVENING, run('old', 'needsMe')).map((item) => outdated(item));
    const empty: AgentOverview = [agentSnapshot({ source: 'paperclip', status: 'offline' })];

    expect(look(offline, MORNING)).toEqual([]);
    expect(look(empty, MORNING)).toEqual([]);
    expect(
      look(read(MORNING, run('old', 'needsMe'), run('new', 'done', MORNING)), MORNING),
    ).toEqual(['paperclip:new']);
  });

  it('starts a newly connected source without news', () => {
    look(read(EVENING, run('old', 'needsMe')), EVENING);
    const connected: AgentOverview = [
      ...read(MORNING, run('old', 'needsMe')),
      agentSnapshot({ source: 'hermes', runs: [run('talk', 'needsMe', MORNING, 'hermes')] }),
    ];

    expect(look(connected, MORNING)).toEqual([]);
  });

  it('stores no content', () => {
    look(read(EVENING, run('a', 'needsMe')), EVENING);

    expect(window.localStorage.getItem(LAST_CHECK_KEY)).toContain('paperclip:a');
    expect(window.localStorage.getItem(LAST_CHECK_KEY)).not.toContain('Tajný');
  });

  it.each<[AgentRunState[], string]>([
    [['needsMe', 'needsMe', 'needsMe', 'failed', 'done', 'done'], '3 čakajú, 1 zlyhalo, 2 hotové'],
    [['needsMe', 'failed', 'failed'], '1 čaká, 2 zlyhali'],
    [Array.from({ length: 5 }, () => 'done'), '5 hotových'],
  ])('counts %j', (states, words) => {
    expect(newsWords(states.map((state, index) => run(String(index), state)))).toBe(
      `Od poslednej kontroly pribudlo: ${words}`,
    );
  });

  it('counts a failure that is known later once', () => {
    const idle = { ...run('talk', 'done', EVENING, 'hermes'), ending: 'idle' as const };
    const broken = run('talk', 'failed', EVENING, 'hermes');
    const talk = (at: Date, item: AgentRun): AgentOverview => [
      agentSnapshot({ source: 'hermes', runs: [item], checkedAt: at.toISOString() }),
    ];
    look(talk(EVENING, idle), EVENING);

    expect(look(talk(MORNING, broken), MORNING)).toEqual(['hermes:talk']);
    const noon = new Date(MORNING.getTime() + 5 * 60 * 60_000);
    expect(look(talk(noon, idle), noon)).toEqual([]);
    expect(look(talk(noon, broken), noon)).toEqual([]);
  });
});
