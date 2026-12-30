import assert from 'node:assert/strict';
import type { Locator, Page } from 'playwright';

export const toast = (page: Page, text: string): Locator =>
  page.locator('.toasts .toast', { hasText: text });

export const assertToastClearOf = async (
  page: Page,
  text: string,
  surface: Locator,
): Promise<void> => {
  await toast(page, text).waitFor();
  const [note, dialog] = await Promise.all([
    toast(page, text).boundingBox(),
    surface.boundingBox(),
  ]);
  assert.ok(note !== null && dialog !== null, 'the notice and the dialog are shown together');
  const covers =
    note.x < dialog.x + dialog.width &&
    dialog.x < note.x + note.width &&
    note.y < dialog.y + dialog.height &&
    dialog.y < note.y + note.height;
  assert.equal(
    covers,
    false,
    `the notice ${JSON.stringify(note)} covers the dialog ${JSON.stringify(dialog)}`,
  );
};
