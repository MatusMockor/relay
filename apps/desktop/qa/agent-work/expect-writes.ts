import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { eventually } from '../greenmail/eventually';
import type { WorkContext } from './work-context';

const SETTLE_MS = 1_500;

const expectNew = async <Write>(
  page: Page,
  writes: () => readonly Write[],
  expected: number,
  act: () => Promise<void>,
  nameOf: (write: Write) => string,
): Promise<readonly Write[]> => {
  const before = writes().length;
  await act();
  await eventually(
    () => Promise.resolve(writes().length - before),
    (count) => count >= expected,
  );
  await page.waitForTimeout(SETTLE_MS);
  const made = writes().slice(before);
  assert.equal(made.length, expected, `requests made: ${made.map(nameOf).join(', ')}`);
  return made;
};

export const expectPaperclip = (
  { agents, page }: WorkContext,
  expected: number,
  act: () => Promise<void>,
) =>
  expectNew(
    page,
    () => agents.paperclip.writes,
    expected,
    act,
    ({ method, path }) => `${method} ${path}`,
  );

export const expectHermes = (
  { agents, page }: WorkContext,
  expected: readonly string[],
  act: () => Promise<void>,
) =>
  expectNew(
    page,
    () => agents.hermes.writes,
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

export const writesOf = ({ agents }: WorkContext) => ({
  paperclip: agents.paperclip.writes.length,
  hermes: agents.hermes.writes.length,
  t3: agents.launcher.threads.length,
});

export const assertNoWrites = async (
  context: WorkContext,
  act: () => Promise<void>,
): Promise<void> => {
  const before = writesOf(context);
  await act();
  await context.page.waitForTimeout(SETTLE_MS);
  assert.deepEqual(writesOf(context), before, 'nothing is sent without an explicit act');
};
