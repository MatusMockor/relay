import assert from 'node:assert/strict';
import { eventually } from '../greenmail/eventually';
import type { WorkContext } from './work-context';

const SETTLE_MS = 1_500;

const expectNew = async <Write>(
  { ledger, page }: WorkContext,
  writes: () => readonly Write[],
  expected: number,
  act: () => Promise<void>,
  nameOf: (write: Write) => string,
): Promise<readonly Write[]> => {
  ledger.assertNothingNew();
  const before = writes().length;
  await act();
  await eventually(
    () => Promise.resolve(writes().length - before),
    (count) => count >= expected,
  );
  await page.waitForTimeout(SETTLE_MS);
  const made = writes().slice(before);
  ledger.accept();
  assert.equal(made.length, expected, `requests made: ${made.map(nameOf).join(', ')}`);
  return made;
};

export const expectPaperclip = (context: WorkContext, expected: number, act: () => Promise<void>) =>
  expectNew(
    context,
    () => context.agents.paperclip.writes,
    expected,
    act,
    ({ method, path }) => `${method} ${path}`,
  );

export const expectHermes = (
  context: WorkContext,
  expected: readonly string[],
  act: () => Promise<void>,
) =>
  expectNew(
    context,
    () => context.agents.hermes.writes,
    expected.length,
    act,
    ({ method }) => method,
  ).then((made) => {
    assert.deepEqual(
      made.map(({ method }) => method),
      expected,
    );
    return made;
  });

export const expectThread = (context: WorkContext, act: () => Promise<void>) =>
  expectNew(
    context,
    () => context.agents.launcher.callsTo('t3_thread_launch'),
    1,
    act,
    () => 't3_thread_launch',
  );

export const assertNoWrites = async (
  { ledger, page }: WorkContext,
  act: () => Promise<void>,
): Promise<void> => {
  ledger.assertNothingNew();
  await act();
  await page.waitForTimeout(SETTLE_MS);
  ledger.assertNothingNew();
};
