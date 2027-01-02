import assert from 'node:assert/strict';
import type { Locator } from 'playwright';
import { assertNoWrites, expectThread } from '../agent-work/expect-writes';
import {
  NEW_WORK,
  newWorkDialog,
  openNewWork,
  startButton,
  tile,
  workText,
} from '../agent-work/new-work-dialog';
import { pickProject } from '../agent-work/pick-project';
import { fileInput } from '../agent-work/work-view';
import { closeLayers } from '../app/layers';
import { SOURCES } from '../app/names';
import { openAllAgents } from '../app/places';
import { takeInEverySize } from '../capture/small-window-shots';
import type { FarmContext } from './farm-context';

const FILE = {
  name: 'osnova.txt',
  mimeType: 'text/plain',
  buffer: Buffer.from('Osnova návodu.'),
};
const TEXT = 'Doplň do projektu návod na spustenie.';
const WITHOUT_FILES = 'Prílohy sa do T3 Code neposielajú. Zostanú tu pre Hermes a Paperclip.';

const assertKept = async (dialog: Locator): Promise<void> => {
  await tile(dialog, SOURCES.paperclip).click();
  await dialog.getByText(FILE.name).first().waitFor();
};

const startWithFile = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await openAllAgents(page);
  const dialog = await openNewWork(page);
  await tile(dialog, SOURCES.paperclip).click();
  await fileInput(dialog).setInputFiles([FILE]);
  await dialog.getByText(FILE.name).first().waitFor();
  await tile(dialog, SOURCES.t3).click();
  await dialog.getByText(WITHOUT_FILES).waitFor();
  await pickProject(dialog);
  await workText(dialog).fill(TEXT);
  await takeInEverySize(context, '13 files stay out of t3 code');
  const count = agents.launcher.threads.length;
  await expectThread(context, async () => {
    await startButton(dialog, NEW_WORK.thread).dblclick();
    await dialog.getByRole('button', { name: 'Otvoriť vlákno' }).waitFor();
  });
  assert.equal(agents.launcher.threads.length, count + 1);
  await closeLayers(page);
};

const keepFile = async ({ page }: FarmContext): Promise<void> => {
  const dialog = await openNewWork(page);
  await assertKept(dialog);
  assert.equal(await workText(dialog).inputValue(), '', 'the sent text is gone');
  await dialog.getByRole('button', { name: new RegExp(`Odstrániť prílohu ${FILE.name}`) }).click();
  await closeLayers(page);
  assert.equal(await newWorkDialog(page).count(), 0);
};

export const keepFilesOfThread = async (context: FarmContext): Promise<void> => {
  const { check } = context;
  await check.attempt('13 a thread in T3 Code starts once without the files', () =>
    startWithFile(context),
  );
  await check.attempt('13 the files stay in the dialog after the thread started', () =>
    assertNoWrites(context, () => keepFile(context)),
  );
};
