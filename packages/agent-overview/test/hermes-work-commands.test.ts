import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { HermesConversationStub } from './support/hermes-conversation-stub';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, takePart, watchConversation } from './support/hermes-work';

const { signal } = new AbortController();
const ref = hermesRef('live');
const COMMAND = 'rm -rf stare';
const DONE = `done terminal: ${COMMAND}`;
const FAILED = `failed terminal: ${COMMAND} (nepodarilo sa)`;

const refused = (error: string, extra: object = {}) => ({
  output: '',
  exit_code: -1,
  error,
  status: 'blocked',
  ...extra,
});

const UNANSWERED = refused('BLOCKED: Command timed out without user response.', {
  user_summary: 'No answer within 5 minutes',
});

const NOT_RUN: readonly (readonly [string, string, unknown])[] = [
  ['an unanswered permission', 'terminal', UNANSWERED],
  ['a denied permission', 'terminal', refused('BLOCKED: Command denied by user.')],
  ['a hard rule', 'terminal', refused('Zakázané pravidlom')],
  ['a guard with its own exit code', 'terminal', { ...refused('Blocked'), exit_code: 1 }],
  ['a pending permission', 'terminal', { ...refused(''), status: 'pending_approval' }],
  ['a plugin', 'terminal', { error: 'Zakázal to doplnok' }],
  ['a missing folder', 'terminal', { ...refused('x'), exit_code: 126, status: 'error' }],
  ['a broken start', 'terminal', { output: '', exit_code: -1, error: 'Failed to start' }],
  [
    'a refused script',
    'execute_code',
    { status: 'error', error: 'BLOCKED', tool_calls_made: 0, duration_seconds: 0 },
  ],
];

const SUCCESS = { output: 'ok', exit_code: 0, error: null };

const RAN_BADLY: readonly (readonly [string, string, unknown])[] = [
  ['a non-zero exit code', 'terminal', { output: '', exit_code: 3, error: null }],
  ['a printed refusal', 'terminal', { output: 'BLOCKED: x', exit_code: 1, error: null }],
  [
    'a stop by the time limit',
    'terminal',
    { output: '', exit_code: 124, error: 'Command timed out after 5 seconds' },
  ],
  [
    'a script with an error',
    'execute_code',
    { status: 'error', output: '', exit_code: 1, error: 'ValueError', duration_seconds: 0.2 },
  ],
];

let stub: HermesStub;
let live: HermesConversationStub;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', { displayName: 'Práca' });
  live = stub.gateway.add({
    id: 'live',
    profile: 'work',
    isLive: true,
    rows: [{ role: 'user', text: 'Uprac' }],
  });
});

afterEach(async () => {
  await stub.stop();
});

const reads = () => stub.paths.filter((path) => path.startsWith('GET ')).length;

const open = async (work = hermesWork(stub)) => {
  const watched = watchConversation(work, ref);
  await watched.until(({ entries }) => {
    expect(entries.length).toBeGreaterThan(0);
  });
  return watched;
};

const closeUnwatched = (result: unknown) => {
  live.storeTool('t1', 'terminal', COMMAND, result);
  live.add({ role: 'assistant', text: 'Hotovo.' });
  live.evict();
  live.isLive = false;
};

describe('a Hermes command that never ran', () => {
  it('is failed when its permission expired while Hermes was closing the conversation', async () => {
    const watched = await open();
    live.startTurn();
    live.useTool('t1', 'terminal', COMMAND);
    live.ask({ kind: 'approval', prompt_id: 'p1', command: COMMAND, choices: ['once', 'deny'] });
    await watched.until(({ requests }) => {
      expect(requests).toHaveLength(1);
    });
    closeUnwatched(UNANSWERED);
    await watched.until(({ state, requests }) => {
      expect([state, requests, watched.steps]).toEqual(['done', [], [FAILED]]);
    });
    expect(stub.gateway.opens).toEqual([]);
    await watched.leave();
  });

  it.each(NOT_RUN)('is failed in the stored history after %s', async (_why, name, result) => {
    live.storeTool('t1', name, COMMAND, result);
    live.isLive = false;
    const watched = await open();
    await watched.until(() => {
      expect(watched.steps).toEqual([`failed ${name}: ${COMMAND} (nepodarilo sa)`]);
    });
    await watched.leave();
  });

  it.each(NOT_RUN)('is failed live after %s', async (_why, name, result) => {
    stub.hidesResults = true;
    const work = hermesWork(stub);
    const watched = await open(work);
    await takePart(work, live);
    live.startTurn();
    live.finishTool('t1', name, COMMAND, false, result);
    await watched.until(({ working }) => {
      expect([working, watched.steps]).toEqual([
        true,
        [`failed ${name}: ${COMMAND} (nepodarilo sa)`],
      ]);
    });
    live.finishTurn('Hotovo.');
    await watched.until(({ working }) => {
      expect([working, watched.texts.at(-1)]).toEqual([false, 'Hermes: Hotovo.']);
      expect(watched.steps).toEqual([`failed ${name}: ${COMMAND} (nepodarilo sa)`]);
    });
    await watched.leave();
  });

  it('is failed when a stop skipped it', async () => {
    live.storeTool('t1', 'terminal', COMMAND, '[Tool execution cancelled]');
    live.skipped.add('t1');
    const watched = await open();
    await watched.until(() => {
      expect(watched.steps).toEqual([FAILED]);
    });
    await watched.leave();
  });

  it('is failed also in an older page', async () => {
    live.storeTool('t1', 'terminal', COMMAND, UNANSWERED);
    Array.from({ length: 250 }, (_, index) =>
      live.add({ role: 'assistant', text: `Správa ${String(index)}` }),
    );
    const work = hermesWork(stub);
    const watched = await open(work);
    const older = await work.earlier(ref, watched.detail?.entries[0]?.id ?? '', signal);
    const oldest = await work.earlier(ref, older.entries[0]?.id ?? '', signal);
    expect(oldest.entries.find(({ kind }) => kind === 'step')).toMatchObject({
      state: 'failed',
      label: 'Spustil príkaz',
    });
    await watched.leave();
  });
});

describe('a Hermes command that ran', () => {
  it('is done live and after reopening when it succeeded', async () => {
    const work = hermesWork(stub);
    const watched = await open(work);
    await takePart(work, live);
    live.startTurn();
    live.finishTool('t1', 'terminal', COMMAND, false, SUCCESS);
    live.finishTool('t2', 'terminal', 'touch x', false, UNANSWERED);
    const steps = [DONE, 'failed terminal: touch x (nepodarilo sa)'];
    await watched.until(() => {
      expect(watched.steps).toEqual(steps);
    });
    await watched.leave();
    const reopened = await open();
    await reopened.until(() => {
      expect(reopened.steps).toEqual(steps);
    });
    await reopened.leave();
  });

  it.each(RAN_BADLY)('is failed live and after reopening after %s', async (_why, name, result) => {
    const work = hermesWork(stub);
    const watched = await open(work);
    await takePart(work, live);
    live.startTurn();
    live.finishTool('t1', name, COMMAND, false, result);
    const steps = [`failed ${name}: ${COMMAND} (nepodarilo sa)`];
    await watched.until(() => {
      expect(watched.steps).toEqual(steps);
    });
    live.finishTurn('Hotovo.');
    await watched.leave();
    const reopened = await open();
    await reopened.until(({ state }) => {
      expect([state, reopened.steps]).toEqual(['done', steps]);
    });
    await reopened.leave();
  });

  it('is not mistaken for an older one with the same id', async () => {
    live.storeTool('t1', 'terminal', COMMAND, UNANSWERED);
    const watched = await open();
    await watched.until(() => {
      expect(watched.steps).toEqual([FAILED]);
    });
    live.add({ role: 'user', text: 'Znova' });
    closeUnwatched({ output: '', exit_code: 0, error: null });
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Hermes: Hotovo.');
      expect(watched.steps.at(-1)).toBe(DONE);
    });
    await watched.leave();
  });
});

describe('reading the stored results', () => {
  it('asks once for each command and never without one', async () => {
    live.isLive = false;
    const watched = await open();
    live.add({ role: 'assistant', text: 'Bez príkazu' });
    live.storeTool('f1', 'read_file', 'a.md', 'obsah');
    await watched.until(() => {
      expect(watched.steps).toEqual(['done read_file: a.md']);
    });
    expect(reads()).toBe(0);
    live.storeTool('t1', 'terminal', COMMAND, UNANSWERED);
    await watched.until(() => {
      expect(watched.steps.at(-1)).toBe(FAILED);
    });
    live.add({ role: 'assistant', text: 'Ďalej' });
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Hermes: Ďalej');
    });
    expect(reads()).toBe(1);
    await watched.leave();
  });

  it('renews an expired sign-in', async () => {
    live.isLive = false;
    const watched = await open();
    stub.accessToken = 'access-9';
    live.storeTool('t1', 'terminal', COMMAND, UNANSWERED);
    await watched.until(() => {
      expect(watched.steps).toEqual([FAILED]);
    });
    await watched.leave();
  });

  it('shows the conversation also when the results cannot be read', async () => {
    stub.hidesResults = true;
    live.storeTool('t1', 'terminal', COMMAND, UNANSWERED);
    live.add({ role: 'assistant', text: 'Hotovo.' });
    const watched = await open();
    await expect.poll(reads).toBeGreaterThan(0);
    expect([watched.steps, watched.texts.at(-1)]).toEqual([[DONE], 'Hermes: Hotovo.']);
    expect(watched.events.map(({ type }) => type)).not.toContain('problem');
    await watched.leave();
  });
});
