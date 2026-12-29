import assert from 'node:assert/strict';
import { askQuestion } from '../app/ask-bar';
import { eventually } from '../greenmail/eventually';
import type { SelectionContext } from './selection-context';

const MARKER = /^<<<(?:END_)?UNTRUSTED_/;
const OPEN = '<<<UNTRUSTED_';
const QUOTED = 'Označený text 1:';

export const quotingPrompts = async ({ ai }: SelectionContext): Promise<readonly string[]> =>
  (await ai.prompts()).filter((prompt) => prompt.includes(QUOTED));

export const promptOf = async (context: SelectionContext, question: string): Promise<string> => {
  const count = (await quotingPrompts(context)).length + 1;
  await askQuestion(context.page, question);
  const prompts = await eventually(
    () => quotingPrompts(context),
    (calls) => calls.length >= count,
  );
  assert.equal(prompts.length, count, 'one question is one AI run');
  return prompts.at(-1) ?? '';
};

export const assertUntrusted = (prompt: string, text: string): void => {
  const lines = prompt.split('\n');
  const found = lines.flatMap((line, index) => (line.includes(text) ? [index] : []));
  assert.ok(found.length > 0, `the prompt contains: ${text}`);
  found.forEach((index) => {
    const marker = lines.slice(0, index).findLast((line) => MARKER.test(line)) ?? '';
    assert.ok(marker.startsWith(OPEN), `untrusted data stays wrapped: ${text}`);
  });
};
