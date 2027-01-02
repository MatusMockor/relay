import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HermesSession } from '../src';
import type { StubRow } from './support/hermes-conversation-stub';
import { hermesCredentials, hermesSource } from './support/hermes-source';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, watchConversation } from './support/hermes-work';
import { readSource } from './support/reading';

const QUESTION: StubRow = { role: 'user', text: 'Uprac' };
const ANSWER: StubRow = { role: 'assistant', text: 'Hotovo.' };
const failedTurn = (metadata?: Record<string, unknown>): StubRow => ({
  role: 'assistant',
  text: 'Skús to znova.',
  display_kind: 'failed_turn',
  ...(metadata === undefined ? {} : { display_metadata: metadata }),
});

const TAILS: readonly (readonly [string, readonly StubRow[], string, string | null])[] = [
  ['an answer', [QUESTION, ANSWER], 'done', 'idle'],
  ['a turn with an error', [QUESTION, failedTurn({ error: 'Model spadol' })], 'failed', null],
  [
    'a turn with an error card only',
    [QUESTION, failedTurn({ error_surface: { code: 'billing' } })],
    'failed',
    null,
  ],
  ['a turn that did not complete', [QUESTION, failedTurn()], 'done', 'interrupted'],
  [
    'an interrupted answer',
    [QUESTION, { ...ANSWER, display_metadata: { interrupted: true } }],
    'done',
    'interrupted',
  ],
  [
    'an open tool',
    [QUESTION, { role: 'tool', tool_call_id: 't1', name: 'read_file', context: 'a.md' }],
    'done',
    'interrupted',
  ],
  ['a refused message', [{ ...QUESTION, display_kind: 'content_refused' }], 'failed', null],
  [
    'a notice after a failure',
    [
      QUESTION,
      failedTurn({ error: 'Model spadol' }),
      { role: 'user', text: 'Proces skončil', display_kind: 'process_complete' },
    ],
    'failed',
    null,
  ],
  ['a new answer after a failure', [failedTurn({ error: 'x' }), QUESTION, ANSWER], 'done', 'idle'],
];

let stub: HermesStub;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', { displayName: 'Práca' });
});

afterEach(async () => {
  await stub.stop();
});

const sourceOf = () =>
  hermesSource({
    baseUrl: stub.url,
    session: new HermesSession(hermesCredentials({ baseUrl: stub.url })),
  });

const tailReads = () => stub.paths.filter((path) => path.startsWith('GET ')).length;

describe('how a Hermes conversation ended', () => {
  it.each(TAILS)('is the same in the list and when opened after %s', async (...tail) => {
    const [, rows, state, ending] = tail;
    stub.gateway.add({ id: 'a', profile: 'work', title: 'Upratovanie', rows });
    const source = sourceOf();
    const { runs } = await readSource(source);
    source.release();
    expect(runs).toMatchObject([{ title: 'Upratovanie', state, ending }]);
    const watched = watchConversation(hermesWork(stub), hermesRef('a'));
    await watched.until((detail) => {
      expect([detail.state, detail.ending]).toEqual([state, ending]);
    });
    await watched.leave();
  });

  it('shows the reason of a failure in the list', async () => {
    stub.gateway.add({ id: 'a', profile: 'work', rows: [failedTurn({ error: 'Model spadol' })] });
    const source = sourceOf();
    expect((await readSource(source)).runs).toMatchObject([{ detail: 'Model spadol' }]);
    source.release();
  });

  it('is asked for again only after new activity', async () => {
    const conversation = stub.gateway.add({ id: 'a', profile: 'work', rows: [QUESTION, ANSWER] });
    const source = sourceOf();
    await readSource(source);
    await readSource(source);
    expect(tailReads()).toBe(1);
    conversation.add(failedTurn({ error: 'Model spadol' }));
    expect((await readSource(source)).runs).toMatchObject([{ state: 'failed' }]);
    expect(tailReads()).toBe(2);
    source.release();
  });

  it('never opens a conversation on the server', async () => {
    const conversation = stub.gateway.add({
      id: 'a',
      profile: 'work',
      isLive: true,
      rows: [QUESTION, failedTurn({ error: 'x' })],
    });
    const source = sourceOf();
    await readSource(source);
    source.release();
    expect([stub.gateway.opens, conversation.viewers.size]).toEqual([[], 0]);
    expect(stub.calls.map(({ method }) => method)).not.toContain('session.transcript');
  });

  it('is not verified while the stored messages cannot be read, never done without work', async () => {
    stub.hidesResults = true;
    stub.gateway.add({ id: 'a', profile: 'work', rows: [failedTurn({ error: 'x' })] });
    const source = sourceOf();
    expect((await readSource(source)).runs).toMatchObject([
      { state: 'done', ending: 'unverified' },
    ]);
    source.release();
  });
});
