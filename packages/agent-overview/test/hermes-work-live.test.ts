import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { HermesConversationStub } from './support/hermes-conversation-stub';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, watchConversation } from './support/hermes-work';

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

const open = async () => {
  const watched = watchConversation(hermesWork(stub), hermesRef('live'));
  await watched.until(({ entries }) => {
    expect(entries.length).toBeGreaterThan(0);
  });
  return watched;
};

const agentText = (texts: readonly string[]) =>
  texts.filter((text) => text.startsWith('Hermes: ')).join('');

describe('a live Hermes turn', () => {
  it('streams text, folds tools into one step and ends with the stored turn', async () => {
    const watched = await open();
    live.startTurn();
    live.write('Pozriem ');
    live.write('sa na to.');
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Hermes: Pozriem sa na to.');
    });
    expect(watched.detail?.entries.at(-1)).toMatchObject({ streaming: true });
    live.seal('Pozriem sa na to.');
    live.useTool('a', 'terminal', 'ls');
    live.useTool('b', 'web_search', 'počasie');
    await watched.until(({ entries }) => {
      expect(entries.at(-1)).toMatchObject({ label: 'Pracuje', state: 'running' });
    });
    live.finishTool('a', 'terminal', 'ls');
    live.finishTool('b', 'web_search', 'počasie');
    live.write('Hotovo.');
    live.finishTurn('Hotovo.');
    await watched.until(({ state, working }) => {
      expect([state, working]).toEqual(['done', false]);
      expect(watched.feed).toEqual([
        'Ty: Začni',
        'Hermes: Pozriem sa na to.',
        '[Použil 2 nástroje]',
        'Hermes: Hotovo.',
      ]);
      expect(watched.detail?.entries.at(-1)?.id).toMatch(/^row:/);
    });
    await watched.leave();
  });

  it('shows text and tools that came before the conversation was opened only once', async () => {
    live.startTurn();
    live.write('Prvá časť.');
    live.seal('Prvá časť.');
    live.useTool('a', 'terminal', 'ls');
    live.finishTool('a', 'terminal', 'ls');
    live.write('Druhá ');
    const watched = await open();
    live.write('časť');
    await watched.until(() => {
      expect(watched.feed).toEqual([
        'Ty: Začni',
        'Hermes: Prvá časť.',
        '[Spustil príkaz]',
        'Hermes: Druhá časť',
      ]);
    });
    await watched.leave();
  });

  it('does not repeat streamed text that the server stored in another form', async () => {
    live.startTurn();
    live.write('<think>úvaha</think>Čistý text');
    live.add({ role: 'assistant', text: 'Čistý  text' });
    live.useTool('a', 'terminal', 'ls');
    live.finishTool('a', 'terminal', 'ls');
    live.useTool('b', 'terminal', 'pwd');
    const watched = await open();
    expect(watched.feed).toEqual(['Ty: Začni', 'Hermes: Čistý  text', '[Pracuje]']);
    await watched.leave();
  });

  it('coalesces many small changes', async () => {
    const watched = await open();
    live.startTurn();
    await watched.until(({ working }) => {
      expect(working).toBe(true);
    });
    const before = watched.events.length;
    const words = Array.from({ length: 400 }, (_, index) => `slovo${String(index)} `);
    words.forEach((word) => {
      live.write(word);
    });
    await watched.until(() => {
      expect(watched.texts.at(-1)?.trim()).toBe(`Hermes: ${words.join('').trim()}`);
    });
    expect(watched.events.length - before).toBeLessThan(20);
    await watched.leave();
  });

  it('ignores a frame that arrives twice', async () => {
    const watched = await open();
    live.startTurn();
    live.write('raz ');
    const [copy] = live.ring.slice(-1);
    live.broadcast({ jsonrpc: '2.0', method: 'event', params: copy });
    live.broadcast({
      jsonrpc: '2.0',
      method: 'event',
      params: { ...copy, seq: live.sequence + 1 },
    });
    live.sequence += 1;
    live.write('dva');
    await watched.until(() => {
      expect(agentText(watched.texts)).toBe('Hermes: raz dva');
    });
    await watched.leave();
  });

  it('keeps the previous answer while the next queued turn starts', async () => {
    const watched = await open();
    live.startTurn();
    live.write('Prvá odpoveď');
    live.finishTurn('Prvá odpoveď');
    live.startTurn();
    live.write('Druhá odpoveď');
    await watched.until(() => {
      expect(watched.texts.slice(-2)).toEqual(['Hermes: Prvá odpoveď', 'Hermes: Druhá odpoveď']);
    });
    await watched.leave();
  });

  it('does not stay working when the end of the turn never came', async () => {
    const watched = await open();
    live.startTurn();
    await watched.until(({ working }) => {
      expect(working).toBe(true);
    });
    live.isRunning = false;
    await watched.until(({ working }) => {
      expect(working).toBe(false);
    });
    await watched.leave();
  });

  it('keeps one step for a tool without an id', async () => {
    const watched = await open();
    live.startTurn();
    live.useTool('', 'constructor', 'vstup');
    live.emit('tool.complete', { tool_id: '', name: 'constructor', is_error: false });
    await watched.until(({ entries }) => {
      expect(entries.at(-1)).toMatchObject({
        label: 'Použil nástroj',
        detail: 'constructor: vstup',
        state: 'done',
      });
    });
    await watched.leave();
  });

  it('tells a failed turn apart', async () => {
    const watched = await open();
    live.startTurn();
    live.emit('error', { message: 'Model neodpovedal' });
    live.finishTurn('', 'error');
    await watched.until(({ state }) => {
      expect(state).toBe('failed');
    });
    expect(watched.detail?.entries.at(-1)).toMatchObject({
      label: 'Hermes prácu nedokončil',
      detail: 'Model neodpovedal',
    });
    live.add({ role: 'assistant', text: 'Model neodpovedal', display_kind: 'failed_turn' });
    live.emit('message.complete', { text: '', status: 'error' });
    await watched.until(() => {
      expect(watched.feed).toEqual(['Ty: Začni', '[Hermes prácu nedokončil]']);
      expect(watched.detail?.entries.at(-1)?.id).toMatch(/^row:/);
    });
    await watched.leave();
  });
});

describe('a lost connection to Hermes', () => {
  it('catches up from the last event without duplicates or gaps', async () => {
    const watched = await open();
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
    expect(stub.gateway.opens).toEqual(['quiet live', 'quiet live']);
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
    const watched = await open();
    live.broadcast({
      jsonrpc: '2.0',
      method: 'event',
      params: { type: 'session.replay_gap', session_id: 'live', payload: {} },
    });
    await watched.until(() => {
      expect(stub.gateway.opens).toHaveLength(2);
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
