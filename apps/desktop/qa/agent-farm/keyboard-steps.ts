import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { assertNoWrites, expectPaperclip } from '../agent-work/expect-writes';
import { agentField, composer, main, side, waitingBar } from '../agent-work/work-view';
import { closeLayers } from '../app/layers';
import { SOURCES } from '../app/names';
import { takeThemed } from '../capture/themed-shots';
import type { FarmContext } from './farm-context';
import { openRow, taskCalled } from './farm-acts';
import { IN_ORDER, WAITING } from './farm-texts';
import { stockWaiting } from './farm-waiting';
import { waitUntilOpened } from './series-view';

const SETTLE_MS = 300;

const focusInside = (page: Page): Promise<boolean> =>
  waitingBar(page).evaluate((bar) => bar.contains(document.activeElement));

const leaveFields = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
};

const walk = async ({ page }: FarmContext): Promise<void> => {
  await openRow(page, SOURCES.paperclip, WAITING.letter);
  await waitingBar(page).waitFor();
  await leaveFields(page);
  await page.keyboard.press('j');
  await waitUntilOpened(page, WAITING.colors, IN_ORDER);
  await page.keyboard.press('k');
  await waitUntilOpened(page, WAITING.letter, IN_ORDER);
};

const focusDecision = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await waitingBar(page).waitFor();
  await leaveFields(page);
  assert.equal(await focusInside(page), false);
  await page.keyboard.press('d');
  await page.waitForTimeout(SETTLE_MS);
  assert.ok(await focusInside(page), 'd moves the focus to the decision bar');
};

const typeLetters = async ({ page }: FarmContext): Promise<void> => {
  await leaveFields(page);
  await page.keyboard.press('r');
  const field = composer(page, agentField());
  assert.ok(await field.evaluate((node) => node === document.activeElement), 'r replies');
  await page.keyboard.type('jkdri');
  assert.equal(await field.inputValue(), 'jkdri', 'letters in a text field are only text');
  await field.fill('');
};

const togglePanel = async ({ page }: FarmContext): Promise<void> => {
  await leaveFields(page);
  const before = await side(page).isVisible();
  await page.keyboard.press('i');
  await page.waitForTimeout(SETTLE_MS);
  assert.notEqual(await side(page).isVisible(), before, 'i shows or hides the detail');
  await page.keyboard.press('i');
};

const decideByKeys = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await leaveFields(page);
  await page.keyboard.press('d');
  const approve = waitingBar(page).getByRole('button', { name: 'Schváliť', exact: true });
  for (let step = 0; step < 4; step += 1) {
    if (await approve.evaluate((node) => node === document.activeElement)) {
      break;
    }
    await page.keyboard.press('Tab');
  }
  await expectPaperclip(context, 1, () => page.keyboard.press('Enter'));
  assert.equal(taskCalled(agents, WAITING.letter).status, 'done');
};

const listShortcuts = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await leaveFields(page);
  await page.keyboard.press('?');
  const sheet = page.getByRole('dialog', { name: 'Klávesové skratky' });
  await sheet.waitFor();
  const text = await sheet.innerText();
  for (const words of [/Nová práca/, /čakajúc/i, /rozhodnut/i, /Odpovedať|Napísať/, /detail/i]) {
    assert.match(text, words);
  }
  await takeThemed(context, '14 shortcut help');
  await closeLayers(page);
  assert.equal(await main(page).count(), 1);
};

export const useKeyboard = async (context: FarmContext): Promise<void> => {
  const { agents, check } = context;
  stockWaiting(agents);
  const steps: readonly (readonly [string, (step: FarmContext) => Promise<void>])[] = [
    ['14 j and k walk over the waiting runs', walk],
    ['14 d only moves the focus', focusDecision],
    ['14 r replies and letters in a field do nothing else', typeLetters],
    ['14 i shows and hides the detail', togglePanel],
    ['14 the shortcut help lists the keys', listShortcuts],
  ];
  for (const [label, step] of steps) {
    await check.attempt(label, () => assertNoWrites(context, () => step(context)));
  }
  await check.attempt('14 a fresh Enter decides once', () => decideByKeys(context));
};
