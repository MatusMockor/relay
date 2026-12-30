import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { eventually } from '../greenmail/eventually';

const TOLERANCE_PX = 1;
const LAYOUT_MS = 2_000;

const collisions = (page: Page): Promise<string[]> =>
  page.evaluate((tolerance) => {
    const bar = document.querySelector('.a-top')?.getBoundingClientRect();
    const parts = Array.from(document.querySelectorAll('.a-top button, .a-top .t-pos > span'))
      .map((element) => {
        const box = element.getBoundingClientRect();
        const clip = element.closest('.t-acts')?.getBoundingClientRect() ?? box;
        return {
          name: element.getAttribute('aria-label') ?? element.textContent,
          left: Math.max(box.left, clip.left),
          right: Math.min(box.right, clip.right),
        };
      })
      .filter(({ left, right }) => right > left);
    return parts.flatMap(({ name, left, right }, index) => [
      ...(right > (bar?.right ?? 0) + tolerance ? [`${name} leaves the bar`] : []),
      ...parts
        .slice(index + 1)
        .filter((other) => other.left < right - tolerance && left < other.right - tolerance)
        .map((other) => `${name} overlaps ${other.name}`),
    ]);
  }, TOLERANCE_PX);

const isReachable = (page: Page, action: string): Promise<boolean> =>
  page
    .locator('.a-top .t-acts')
    .getByRole('button', { name: action, exact: true })
    .evaluate((button) => {
      const { left, right, top, bottom, width } = button.getBoundingClientRect();
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
      return width > 0 && left >= 0 && right <= window.innerWidth && button.contains(hit);
    });

export const assertActionReachable = async (
  page: Page,
  action: string,
  state: string,
): Promise<void> => {
  const reachable = await eventually(() => isReachable(page, action), Boolean, LAYOUT_MS);
  assert.ok(reachable, `${state}: ${action} can be pressed`);
};

export const assertTopBarFits = async (page: Page, state: string): Promise<void> => {
  assert.ok((await page.locator('.a-top .t-acts button').count()) > 0, 'a mail is open');
  const found = await eventually(
    () => collisions(page),
    (names) => names.length === 0,
    LAYOUT_MS,
  );
  assert.equal(found.length, 0, `${state}: ${found.join(', ')}`);
};
