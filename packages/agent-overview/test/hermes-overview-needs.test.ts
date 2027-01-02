import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HermesSession } from '../src';
import type { HermesConversationStub } from './support/hermes-conversation-stub';
import { hermesCredentials, hermesSource } from './support/hermes-source';
import { HermesStub } from './support/hermes-stub';
import { readSource } from './support/reading';

const APPROVAL = {
  kind: 'approval',
  prompt_id: 'p1',
  description: 'Zmazať starý priečinok?',
  command: 'rm -rf stare',
  choices: ['once', 'deny'],
};

let stub: HermesStub;
let live: HermesConversationStub;
let source: ReturnType<typeof hermesSource>;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', { displayName: 'Práca' });
  live = stub.gateway.add({
    id: 'live',
    profile: 'work',
    isLive: true,
    rows: [{ role: 'user', text: 'Uprac' }],
  });
  source = hermesSource({
    baseUrl: stub.url,
    session: new HermesSession(hermesCredentials({ baseUrl: stub.url })),
  });
});

afterEach(async () => {
  source.release();
  await stub.stop();
});

const needs = async () => (await readSource(source)).runs.map(({ need }) => need);

describe('what a waiting Hermes conversation needs', () => {
  it('is a permission with its description and without a guessed deadline', async () => {
    live.ask({ ...APPROVAL, timeout_s: 300 });
    expect(await needs()).toEqual([
      { kind: 'permission', text: 'Zmazať starý priečinok?', expiresAt: null },
    ]);
  });

  it('is a question with its text, cut to the limit', async () => {
    live.ask({ kind: 'clarify', prompt_id: 'q1', question: 'Ktorý deň? '.repeat(100) });
    const [need] = await needs();
    expect(need?.kind).toBe('question');
    expect(need?.text).toHaveLength(500);
  });

  it('stays a permission also when Relay cannot show it whole', async () => {
    live.ask({ ...APPROVAL, choices: ['always'] });
    expect(await needs()).toMatchObject([{ kind: 'permission' }]);
  });

  it('is unknown when the server no longer has the question', async () => {
    live.ask(APPROVAL);
    live.evict();
    expect(await needs()).toEqual([{ kind: 'other', text: null, expiresAt: null }]);
  });

  it('follows the next question without opening the conversation', async () => {
    live.ask(APPROVAL);
    await needs();
    live.settle('p1');
    live.ask({ kind: 'clarify', prompt_id: 'q1', question: 'Ktorý deň?' });
    expect(await needs()).toMatchObject([{ kind: 'question', text: 'Ktorý deň?' }]);
    expect([stub.gateway.opens, live.viewers.size]).toEqual([[], 0]);
  });
});
