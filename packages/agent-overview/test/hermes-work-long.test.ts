import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, watchConversation } from './support/hermes-work';

const { signal } = new AbortController();
const ref = hermesRef('long');

let stub: HermesStub;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', { displayName: 'Práca' });
});

afterEach(async () => {
  await stub.stop();
});

const talk = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    role: index % 2 === 0 ? 'user' : 'assistant',
    text: `Správa ${String(index + 1)}`,
  }));

const open = async (work = hermesWork(stub)) => {
  const watched = watchConversation(work, ref);
  await watched.until(({ entries }) => {
    expect(entries.length).toBeGreaterThan(0);
  });
  return watched;
};

describe('a Hermes conversation that stays open', () => {
  it('bounds the window and reads the older part on demand', async () => {
    const long = stub.gateway.add({ id: 'long', profile: 'work', rows: talk(100) });
    const work = hermesWork(stub);
    const watched = await open(work);
    for (let round = 0; round < 6; round += 1) {
      talk(50).forEach((row) => long.add(row));
      const last = long.rows.at(-1);
      await watched.until(({ entries }) => {
        expect(entries.at(-1)?.id).toBe(`row:${String(last?.row_id)}`);
      });
    }
    const entries = watched.detail?.entries ?? [];
    expect(entries.length).toBeLessThanOrEqual(300);
    expect(watched.detail?.hasEarlier).toBe(true);
    const [first] = entries;
    const page = await work.earlier(ref, first?.id ?? '', signal);
    const before = Number(first?.id.replace('row:', '')) - 1;
    expect(page.entries.at(-1)?.id).toBe(`row:${String(before)}`);
    await watched.leave();
  });

  it('bounds one long turn and keeps its order', async () => {
    const long = stub.gateway.add({ id: 'long', profile: 'work', isLive: true, rows: talk(1) });
    const watched = await open();
    long.startTurn();
    const count = 400;
    for (let index = 1; index <= count; index += 1) {
      long.seal(`Krok ${String(index)}`);
      long.useTool(`t${String(index)}`, 'terminal', `ls ${String(index)}`);
      long.finishTool(`t${String(index)}`, 'terminal', `ls ${String(index)}`);
      if (index % 20 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
    }
    long.write('Koniec');
    await watched.until(({ entries }) => {
      expect(watched.texts.at(-1)).toBe('Hermes: Koniec');
      expect(entries.length).toBeLessThanOrEqual(400);
    });
    const steps = watched.texts.filter((text) => text.startsWith('Hermes: Krok'));
    expect(steps.at(-1)).toBe(`Hermes: Krok ${String(count)}`);
    const from = count - steps.length + 1;
    expect(steps).toEqual(steps.map((_, index) => `Hermes: Krok ${String(from + index)}`));
    await watched.leave();
  });

  it('keeps calls of a tool without an id apart in a long turn', async () => {
    const long = stub.gateway.add({ id: 'long', profile: 'work', isLive: true, rows: talk(1) });
    const watched = await open();
    long.startTurn();
    const call = (index: number) => {
      const named = { tool_id: '', name: 'search', context: `hľadanie ${String(index)}` };
      long.emit('tool.start', named);
      long.emit('tool.complete', { ...named, is_error: false });
      long.emit('message.interim', { text: `Medzitext ${String(index)}`, segment: index });
    };
    for (let index = 1; index <= 78; index += 1) {
      long.useTool(`t${String(index)}`, 'terminal', 'ls');
      long.finishTool(`t${String(index)}`, 'terminal', 'ls');
    }
    call(1);
    call(2);
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Hermes: Medzitext 2');
    });
    Array.from({ length: 60 }, (_, index) => index + 3).forEach(call);
    await watched.until(({ entries }) => {
      expect(watched.texts.at(-1)).toBe('Hermes: Medzitext 62');
      expect(new Set(entries.map(({ id }) => id)).size).toBe(entries.length);
      expect(watched.steps.filter((step) => step.includes('hľadanie'))).toHaveLength(62);
    });
    await watched.leave();
  });

  it('publishes only what changed while the answer grows', async () => {
    const long = stub.gateway.add({ id: 'long', profile: 'work', isLive: true, rows: talk(99) });
    const watched = await open();
    long.startTurn();
    long.write('Začiatok ');
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Hermes: Začiatok ');
    });
    const before = watched.events.length;
    long.write('a koniec');
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Hermes: Začiatok a koniec');
    });
    expect(watched.events.slice(before)).toMatchObject([
      { type: 'entry', entry: { markdown: 'Začiatok a koniec' } },
    ]);
    await watched.leave();
  });
});
