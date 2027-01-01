import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { HermesConversationStub } from './support/hermes-conversation-stub';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, takePart, watchConversation } from './support/hermes-work';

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

const { signal } = new AbortController();

const open = async (work = hermesWork(stub)) => {
  const watched = watchConversation(work, hermesRef('live'));
  await watched.until(({ entries }) => {
    expect(entries.length).toBeGreaterThan(0);
  });
  return watched;
};

describe('a lost connection to Hermes', () => {
  it('catches up from the last event without duplicates or gaps', async () => {
    const work = hermesWork(stub);
    const watched = await open(work);
    await takePart(work, live);
    stub.gateway.opens.length = 0;
    live.startTurn();
    live.write('Jeden ');
    await watched.until(() => {
      expect(watched.texts.at(-1)).toMatch(/^Hermes: Jeden/);
    });
    stub.drop();
    live.write('dva ');
    live.write('tri');
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Hermes: Jeden dva tri');
    });
    expect(watched.events.map(({ type }) => type)).toEqual(
      expect.arrayContaining(['problem', 'recovered']),
    );
    expect(stub.gateway.opens).toEqual(['quiet live']);
    await watched.leave();
  });

  it('reads the conversation again when the missed events are gone', async () => {
    const watched = await open();
    live.startTurn();
    live.write('Začiatok');
    await watched.until(() => {
      expect(watched.texts).toHaveLength(2);
    });
    stub.drop();
    live.write(' a koniec');
    live.finishTurn('Začiatok a koniec');
    live.evict();
    await watched.until(({ state }) => {
      expect(state).toBe('done');
      expect(watched.texts).toEqual(['Ty: Začni', 'Hermes: Začiatok a koniec']);
    });
    await watched.leave();
  });

  it('survives a restarted server', async () => {
    const watched = await open();
    stub.drop();
    live.restart();
    live.add({ role: 'assistant', text: 'Po reštarte' });
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Hermes: Po reštarte');
    });
    live.startTurn();
    live.write('Znova živé');
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Hermes: Znova živé');
    });
    await watched.leave();
  });

  it('joins again when the server says that events were skipped', async () => {
    const work = hermesWork(stub);
    const watched = await open(work);
    await takePart(work, live);
    stub.gateway.opens.length = 0;
    live.broadcast({
      jsonrpc: '2.0',
      method: 'event',
      params: { type: 'session.replay_gap', session_id: 'live', payload: {} },
    });
    await watched.until(() => {
      expect(stub.gateway.opens).toHaveLength(1);
    });
    await watched.leave();
  });

  it('explains that the gateway does not run and returns with it', async () => {
    const watched = await open();
    stub.isGatewayDown = true;
    stub.drop();
    await watched.until(() => {
      expect(watched.events.filter(({ type }) => type === 'problem').at(-1)).toMatchObject({
        problem: { code: 'offline' },
      });
    });
    stub.isGatewayDown = false;
    await watched.until(() => {
      expect(watched.events.at(-1)?.type).toBe('detail');
      expect(watched.events.map(({ type }) => type)).toContain('recovered');
    });
    await watched.leave();
  });

  it('asks for a sign-in when the session expired', async () => {
    const watched = await open();
    stub.accessToken = 'rotated';
    stub.refreshToken = 'rotated';
    stub.drop();
    await watched.until(() => {
      expect(watched.events.at(-1)).toMatchObject({
        type: 'problem',
        problem: { code: 'signInRequired' },
      });
    });
    await watched.leave();
  });
});

describe('a gateway lost after it took a message', () => {
  it('never claims that the message was not sent', async () => {
    stub.lossCode = 4513;
    stub.gateway.loseReplyTo('prompt.submit');
    const requestKey = '7d1f0a52-58c2-4a0b-9d3b-0a4f6f0f1a11';
    const message = {
      ref: hermesRef('live'),
      replyKey: 'open',
      text: 'Raz',
      files: [],
      requestKey,
    };
    const sent = hermesWork(stub).reply(message, signal);
    await expect(sent).resolves.toMatchObject({ status: 'uncertain' });
    expect(live.submitted.size).toBe(1);
  });
});

describe('a turn stopped after an outage', () => {
  it('replaces the streamed text with the stored answer', async () => {
    live.startTurn();
    const work = hermesWork(stub);
    const watched = watchConversation(work, hermesRef('live'));
    await watched.until(({ stopKey }) => {
      expect(stopKey).not.toBeNull();
    });
    await takePart(work, live);
    live.write('jeden ');
    await watched.until(() => {
      expect(watched.texts.at(-1)).toMatch(/jeden/);
    });
    stub.drop();
    live.viewers.clear();
    live.write('dva ');
    await watched.until(() => {
      expect(watched.texts.at(-1)?.trim()).toBe('Hermes: jeden dva');
    });
    await expect.poll(() => live.viewers.size).toBe(1);
    live.write('tri');
    await watched.until(({ stopKey }) => {
      expect([stopKey, watched.texts.at(-1)]).toEqual(['2', 'Hermes: jeden dva tri']);
    });
    await work.stop({ ref: hermesRef('live'), stopKey: '2' }, signal);
    live.emit('message.delta', { text: ' štyri', turn_id: live.turnId, segment: 0, offset: 13 });
    await watched.until(({ working }) => {
      expect(working).toBe(false);
      expect(watched.texts).toEqual(['Ty: Začni', 'Hermes: jeden tri']);
    });
    await watched.leave();
  });
});
