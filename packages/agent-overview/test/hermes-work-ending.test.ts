import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HermesSession } from '../src';
import type { StubRow } from './support/hermes-conversation-stub';
import { hermesCredentials, hermesSource } from './support/hermes-source';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, watchConversation } from './support/hermes-work';
import { readSource } from './support/reading';

const QUESTION: StubRow = { role: 'user', text: 'Uprac' };
const ANSWER: StubRow = { role: 'assistant', text: 'Hotovo.' };
const FAILURE: StubRow = {
  role: 'assistant',
  text: 'Skús to znova.',
  display_kind: 'failed_turn',
  display_metadata: { error: 'Model spadol' },
};
const NOTICE: StubRow = { role: 'user', text: 'Proces skončil', display_kind: 'process_complete' };
const HIDDEN: StubRow = { role: 'user', text: 'Skryté', display_kind: 'hidden' };
const many = (row: StubRow, count: number): StubRow[] => Array.from({ length: count }, () => row);

let stub: HermesStub;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', { displayName: 'Práca' });
});

afterEach(async () => {
  await stub.stop();
});

const add = (rows: readonly StubRow[]) => stub.gateway.add({ id: 'a', profile: 'work', rows });

const listed = async () => {
  const source = hermesSource({
    baseUrl: stub.url,
    session: new HermesSession(hermesCredentials({ baseUrl: stub.url })),
  });
  const { runs } = await readSource(source);
  source.release();
  return runs.map(({ state, ending }) => [state, ending]);
};

const storedReads = () => stub.paths.filter((path) => path.startsWith('GET ')).length;

const FAILED = ['failed', null];
const UNVERIFIED = ['done', 'unverified'];

describe('the ending of an opened Hermes conversation', () => {
  it.each([
    ['99 notices after a failure', [FAILURE, ...many(NOTICE, 99)], FAILED],
    ['100 notices after a failure', [FAILURE, ...many(NOTICE, 100)], FAILED],
    ['the last failure in reach', [QUESTION, FAILURE, ...many(NOTICE, 259)], FAILED],
    ['a failure just out of reach', [QUESTION, FAILURE, ...many(NOTICE, 260)], UNVERIFIED],
    ['hidden rows out of reach', [QUESTION, FAILURE, ...many(HIDDEN, 260)], UNVERIFIED],
    ['100 notices after an answer', [QUESTION, ANSWER, ...many(NOTICE, 100)], ['done', 'idle']],
    ['nothing but 150 notices', many(NOTICE, 150), ['done', 'idle']],
  ])('is the same as in the list with %s', async (_what, rows, expected) => {
    add(rows);
    expect(await listed()).toEqual([expected]);
    const watched = watchConversation(hermesWork(stub), hermesRef('a'));
    await watched.until(({ state, ending }) => {
      expect([state, ending]).toEqual(expected);
    });
    await watched.leave();
  });

  it('asks for nothing more when the last turn is loaded', async () => {
    add([...many(ANSWER, 150), QUESTION, FAILURE, ...many(NOTICE, 50)]);
    const watched = watchConversation(hermesWork(stub), hermesRef('a'));
    await watched.until(({ state }) => {
      expect(state).toBe('failed');
    });
    await watched.leave();
    expect(storedReads()).toBe(0);
  });

  it('never turns unverified while notices push the failure out of the page', async () => {
    const conversation = add([QUESTION, FAILURE, ...many(NOTICE, 98)]);
    const watched = watchConversation(hermesWork(stub), hermesRef('a'));
    await watched.until(({ state }) => {
      expect(state).toBe('failed');
    });
    conversation.add(NOTICE);
    conversation.add(NOTICE);
    await watched.until(({ entries }) => {
      expect(entries).toHaveLength(102);
    });
    const states = watched.events.flatMap((event) =>
      event.type === 'detail' ? [event.detail.state] : [],
    );
    expect(new Set(states)).toEqual(new Set(['failed']));
    await watched.leave();
  });

  it('is found later when the stored messages could not be read at first', async () => {
    add([QUESTION, FAILURE, ...many(NOTICE, 100)]);
    stub.brokenResults.add('a');
    let now = Date.parse('2026-01-02T09:00:00.000Z');
    const work = hermesWork(stub, new AbortController().signal, () => new Date(now));
    const watched = watchConversation(work, hermesRef('a'));
    await watched.until(({ state, ending }) => {
      expect([state, ending]).toEqual(UNVERIFIED);
    });
    const calls = stub.calls.length;
    await expect.poll(() => stub.calls.length).toBeGreaterThan(calls + 6);
    expect(storedReads()).toBe(1);
    stub.brokenResults.clear();
    now += 31_000;
    await watched.until(({ state }) => {
      expect(state).toBe('failed');
    });
    await watched.leave();
  });
});
