import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';
import { eventually } from '../greenmail/eventually';
import { NEXT, SIDEBAR } from './names';
import { nextList } from './places';
import { sidebarBadge } from './sidebar';

export const nextRow = (page: Page, text: string): Locator =>
  nextList(page).getByRole('option').filter({ hasText: text }).first();

const rowText = (row: Locator): Promise<string> => row.first().innerText();

export const firstRowText = (page: Page): Promise<string> =>
  rowText(nextList(page).getByRole('option'));

export const selectedRowText = (page: Page): Promise<string> =>
  rowText(nextList(page).getByRole('option', { selected: true }));

export const nextTexts = (page: Page): Promise<string> => nextList(page).innerText();

export const assertOrder = async (page: Page, expected: readonly string[]): Promise<void> => {
  const text = await eventually(
    () => nextTexts(page),
    (shown) => expected.every((item) => shown.includes(item)),
  );
  const places = expected.map((item) => text.indexOf(item));
  assert.deepEqual(
    expected.filter((_item, index) => places[index] === -1),
    [],
    'every expected item is listed',
  );
  assert.deepEqual(
    places,
    [...places].sort((left, right) => left - right),
    'items are in order',
  );
};

export const assertCount = async (page: Page, expected: number): Promise<void> => {
  const badge = sidebarBadge(page, SIDEBAR.next);
  const shown = await eventually(
    async () => ((await badge.count()) === 0 ? '0' : badge.innerText()),
    (text) => text === String(expected),
  );
  assert.equal(shown, String(expected), `${NEXT.title} counts what waits`);
};

export const waitUntilGone = (page: Page, text: string): Promise<void> =>
  nextList(page).getByText(text).first().waitFor({ state: 'detached', timeout: 30_000 });
