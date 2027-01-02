import type { AgentRun } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HermesSession } from '../src';
import { type StubRow, STARTED_AT } from './support/hermes-conversation-stub';
import { hermesCredentials, hermesSource } from './support/hermes-source';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, watchConversation } from './support/hermes-work';
import { NOW, readSource } from './support/reading';

const QUESTION: StubRow = { role: 'user', text: 'Uprac' };
const FAILURE: StubRow = {
  role: 'assistant',
  text: 'Skús to znova.',
  display_kind: 'failed_turn',
  display_metadata: { error: 'Model spadol' },
};
const noticesOf = (count: number): StubRow[] =>
  Array.from({ length: count }, () => ({
    role: 'user',
    text: 'Proces skončil',
    display_kind: 'process_complete',
  }));

let stub: HermesStub;
let now: Date;
let source: ReturnType<typeof hermesSource>;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', { displayName: 'Práca' });
  now = NOW;
  source = hermesSource({
    baseUrl: stub.url,
    session: new HermesSession(hermesCredentials({ baseUrl: stub.url })),
    now: () => now,
  });
});

afterEach(async () => {
  source.release();
  await stub.stop();
});

const add = (id: string, rows: readonly StubRow[], age = 0) =>
  stub.gateway.add({
    id,
    profile: 'work',
    title: id,
    rows: rows.map((row) => ({ timestamp: STARTED_AT - age, ...row })),
  });

const readLater = async (seconds: number): Promise<readonly AgentRun[]> => {
  now = new Date(now.getTime() + seconds * 1000);
  return (await readSource(source)).runs;
};

const endingOf = (runs: readonly AgentRun[], id: string) => {
  const run = runs.find(({ title }) => title === id);
  return run?.state === 'done' ? run.ending : run?.state;
};

const tailReads = (id: string) =>
  stub.paths.filter((path) => path.startsWith(`GET /api/sessions/${id}/`)).length;

describe('Hermes conversations whose ending cannot be read', () => {
  const broken = Array.from({ length: 8 }, (_, index) => `zlý-${String(index)}`);

  beforeEach(() => {
    broken.forEach((id, index) => {
      add(id, [QUESTION, FAILURE], index);
      stub.brokenResults.add(encodeURIComponent(id));
    });
    add('starší', [QUESTION, FAILURE], 3_600);
  });

  it('do not keep an older failure from being found', async () => {
    const seen: unknown[] = [];
    for (let reading = 0; reading < 4; reading += 1) {
      seen.push(endingOf(await readLater(15), 'starší'));
    }
    expect(seen.at(-1)).toBe('failed');
  });

  it('are asked less and less often and recover on their own', async () => {
    for (let reading = 0; reading < 40; reading += 1) {
      await readLater(15);
    }
    const [first = ''] = broken;
    const asked = tailReads(encodeURIComponent(first));
    expect(asked).toBeGreaterThanOrEqual(3);
    expect(asked).toBeLessThanOrEqual(6);
    stub.brokenResults.clear();
    await readLater(300);
    const runs = await readLater(300);
    expect(broken.map((id) => endingOf(runs, id))).toEqual(broken.map(() => 'failed'));
  });
});

describe('notices after the last Hermes turn', () => {
  it.each([10, 60, 200])('do not hide its failure, %i of them', async (count) => {
    add('a', [QUESTION, FAILURE, ...noticesOf(count)]);
    expect(endingOf(await readLater(15), 'a')).toBe('failed');
  });

  it('leave it unverified when there are too many, in the list and when opened', async () => {
    add('a', [QUESTION, FAILURE, ...noticesOf(600)]);
    expect(endingOf(await readLater(15), 'a')).toBe('unverified');
    expect(endingOf(await readLater(15), 'a')).toBe('unverified');
    expect(tailReads('a')).toBe(3);
    const watched = watchConversation(hermesWork(stub), hermesRef('a'));
    await watched.until(({ state, ending }) => {
      expect([state, ending]).toEqual(['done', 'unverified']);
    });
    await watched.leave();
  });

  it('are no work when nothing else is stored', async () => {
    add('a', noticesOf(12));
    expect(endingOf(await readLater(15), 'a')).toBe('idle');
  });
});
