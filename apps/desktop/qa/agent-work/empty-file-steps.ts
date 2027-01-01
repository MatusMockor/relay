import assert from 'node:assert/strict';
import { SOURCES } from '../app/names';
import { toast } from '../app/toasts';
import { assertNoWrites } from './expect-writes';
import { newWorkDialog, openNewWork } from './new-work-dialog';
import type { WorkContext } from './work-context';
import { TASKS } from './work-texts';
import { fileInput, main, openRunsOf, openWork } from './work-view';

const EMPTY = { name: 'prazdny.txt', mimeType: 'text/plain', buffer: Buffer.alloc(0) };
const REFUSED = `Súbor ${EMPTY.name} je prázdny, nedá sa poslať.`;

const refuseInComposer = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  await openWork(page, SOURCES.paperclip, TASKS.reply);
  await assertNoWrites(context, async () => {
    await fileInput(main(page)).setInputFiles(EMPTY);
    await toast(page, REFUSED).waitFor();
  });
  assert.equal(await main(page).getByText(EMPTY.name).count(), 0, 'the file is not attached');
};

const refuseInDialog = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  await openRunsOf(page, SOURCES.paperclip);
  const dialog = await openNewWork(page);
  await assertNoWrites(context, async () => {
    await fileInput(dialog).setInputFiles(EMPTY);
    await dialog.getByRole('alert').filter({ hasText: REFUSED }).waitFor();
  });
  assert.equal(await dialog.getByRole('list', { name: 'Prílohy' }).count(), 0);
  await page.keyboard.press('Escape');
  await newWorkDialog(page).waitFor({ state: 'detached' });
};

export const refuseEmptyFiles = async (context: WorkContext): Promise<void> => {
  const { check } = context;
  await check.attempt('an empty file is refused in the composer', () => refuseInComposer(context));
  await check.attempt('an empty file is refused in the new work', () => refuseInDialog(context));
};
