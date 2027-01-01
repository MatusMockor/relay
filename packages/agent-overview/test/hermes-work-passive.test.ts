import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { HermesConversationStub } from './support/hermes-conversation-stub';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, watchConversation } from './support/hermes-work';

const { signal } = new AbortController();
const ref = hermesRef('live');
const KEY = '7d1f0a52-58c2-4a0b-9d3b-0a4f6f0f1a11';
const APPROVAL = {
  kind: 'approval',
  prompt_id: 'p1',
  command: 'rm stare.txt',
  description: 'Zmazať súbor',
  choices: ['once', 'deny'],
};

let stub: HermesStub;
let live: HermesConversationStub;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', { displayName: 'Práca' });
  live = stub.gateway.add({
    id: 'live',
    profile: 'work',
    isLive: true,
    rows: [{ role: 'user', text: 'Začni' }],
  });
});

afterEach(async () => {
  await stub.stop();
});

const callsOf = (method: string) => stub.calls.filter((call) => call.method === method).length;

const open = async (work = hermesWork(stub)) => {
  const watched = watchConversation(work, ref);
  await watched.until(({ entries }) => {
    expect(entries.length).toBeGreaterThan(0);
  });
  return watched;
};

describe('following Hermes without joining', () => {
  it('shows a whole turn with its requests and never joins', async () => {
    const watched = await open();
    live.startTurn();
    live.write('Pozriem sa.');
    await watched.until(({ stopKey }) => {
      expect([stopKey, watched.texts.at(-1)]).toEqual(['2', 'Hermes: Pozriem sa.']);
    });
    live.ask(APPROVAL);
    await watched.until(({ state, requests }) => {
      expect([state, requests]).toMatchObject(['needsMe', [{ id: 'approval:p1' }]]);
    });
    live.settle('p1');
    live.call('srq-1', 'clarify', { questions: [{ qid: 'a', question: 'Farba?' }] });
    await watched.until(({ requests }) => {
      expect(requests).toMatchObject([{ id: 'ask:srq-1:a', text: 'Farba?' }]);
    });
    live.withdraw('srq-1');
    live.finishTurn('Pozriem sa.');
    await watched.until(({ state, requests, stopKey }) => {
      expect([state, requests, stopKey]).toEqual(['done', [], null]);
      expect(watched.texts).toEqual(['Ty: Začni', 'Hermes: Pozriem sa.']);
    });
    await watched.leave();
    expect([stub.gateway.opens, stub.gateway.detached]).toEqual([[], []]);
  });

  it('joins with the first act of the owner and leaves without ending the work', async () => {
    const work = hermesWork(stub);
    live.startTurn();
    live.write('Jeden ');
    const watched = await open(work);
    expect(live.viewers.size).toBe(0);
    await work.reply(
      { ref, replyKey: 'open', text: 'Ešte toto', files: [], requestKey: KEY },
      signal,
    );
    await expect.poll(() => live.viewers.size).toBe(1);
    live.write('dva');
    await watched.until(() => {
      expect(watched.texts).toEqual(['Ty: Začni', 'Hermes: Jeden dva', 'Ty: Ešte toto']);
    });
    await watched.leave();
    await expect.poll(() => live.viewers.size).toBe(0);
    expect(live.isRunning).toBe(true);
    expect(new Set(stub.gateway.opens)).toEqual(new Set(['quiet live']));
  });

  it('asks less often when nothing works', async () => {
    const watched = await open();
    const rate = async () => {
      const before = callsOf('session.events.since');
      await new Promise((resolve) => setTimeout(resolve, 600));
      return callsOf('session.events.since') - before;
    };
    const resting = await rate();
    live.startTurn();
    await watched.until(({ working }) => {
      expect(working).toBe(true);
    });
    expect(await rate()).toBeGreaterThan(resting * 1.5);
    await watched.leave();
  });

  it('says that Hermes waits even when the request itself is not known', async () => {
    live.startTurn();
    live.prompts.push({ ...APPROVAL, execution_generation: live.generation });
    const watched = await open();
    await watched.until(({ state, requests }) => {
      expect(state).toBe('needsMe');
      expect(requests).toMatchObject([{ kind: 'elsewhere' }]);
    });
    live.prompts.length = 0;
    await watched.until(({ state, requests }) => {
      expect([state, requests]).toEqual(['working', []]);
    });
    await watched.leave();
  });

  it('keeps showing a conversation that Hermes put to sleep', async () => {
    const watched = await open();
    live.startTurn();
    live.write('Začiatok');
    await watched.until(({ working }) => {
      expect(working).toBe(true);
    });
    live.add({ role: 'assistant', text: 'Začiatok a koniec' });
    live.isLive = false;
    await watched.until(({ state }) => {
      expect(state).toBe('done');
      expect(watched.texts).toEqual(['Ty: Začni', 'Hermes: Začiatok a koniec']);
    });
    expect(watched.events.map(({ type }) => type)).not.toContain('problem');
    await watched.leave();
  });

  it('reads the conversation again when the followed events are gone', async () => {
    const watched = await open();
    live.startTurn();
    live.write('Začiatok');
    await watched.until(() => {
      expect(watched.texts).toHaveLength(2);
    });
    live.restart();
    live.finishTurn('Začiatok a koniec');
    await watched.until(({ state }) => {
      expect(state).toBe('done');
      expect(watched.texts).toEqual(['Ty: Začni', 'Hermes: Začiatok a koniec']);
    });
    expect(stub.gateway.opens).toEqual([]);
    await watched.leave();
  });
});

describe('the work that a stop names', () => {
  it('never stops other work than the displayed one', async () => {
    const work = hermesWork(stub);
    live.startTurn();
    const watched = await open(work);
    await watched.until(({ stopKey }) => {
      expect(stopKey).toBe('2');
    });
    live.finishTurn('Hotovo.');
    live.startTurn();
    await expect(work.stop({ ref, stopKey: '2' }, signal)).rejects.toMatchObject({
      reason: 'changed',
    });
    expect([stub.gateway.interrupts, live.isRunning]).toEqual([[], true]);
    await watched.until(({ stopKey }) => {
      expect(stopKey).toBe('3');
    });
    await watched.leave();
  });

  it('offers no stop while the running work is not known', async () => {
    live.startTurn();
    live.evict();
    const watched = await open();
    await watched.until(({ working, stopKey }) => {
      expect([working, stopKey]).toEqual([true, null]);
    });
    live.write('Ďalej');
    await watched.until(({ stopKey }) => {
      expect(stopKey).toBe('2');
    });
    await watched.leave();
  });
});
