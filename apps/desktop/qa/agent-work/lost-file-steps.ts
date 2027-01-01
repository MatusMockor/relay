import assert from 'node:assert/strict';
import { SOURCES } from '../app/names';
import { toast } from '../app/toasts';
import { takeThemed } from '../capture/themed-shots';
import { assertNoWrites, expectPaperclip } from './expect-writes';
import { commentsWith } from './task-reply-steps';
import { sentWith } from './unsure-reply-steps';
import type { WorkContext } from './work-context';
import { SENT, TASKS } from './work-texts';
import { agentField, composer, fileInput, main, openWork, WORK, workButton } from './work-view';

const FILE = {
  name: 'cennik.txt',
  mimeType: 'text/plain',
  buffer: Buffer.from('Cena za rok: 120'),
};
const CHANGED = { ...FILE, buffer: Buffer.from('Cena za rok: 999') };

const storedFiles = ({ agents }: WorkContext) =>
  agents.paperclip
    .issue('ACM-7')
    ?.files.filter(({ originalFilename }) => originalFilename === FILE.name) ?? [];

export const leaveUnsureFile = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await openWork(page, SOURCES.paperclip, TASKS.reply);
  await fileInput(main(page)).setInputFiles(FILE);
  await main(page).getByText(FILE.name).first().waitFor();
  await composer(page, agentField()).fill(SENT.lostFile);
  agents.paperclip.lostWrites = 'allButFiles';
  await expectPaperclip(context, 2, () => workButton(page, WORK.send).click());
  agents.paperclip.recover();
  await main(page).getByText(WORK.unsure).waitFor();
  assert.equal(commentsWith(context, SENT.lostFile).length, 0);
  assert.equal(storedFiles(context).length, 1, 'the file arrived before the answer was lost');
};

export const continueUnsureFile = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  const again = workButton(page, WORK.again);
  await openWork(page, SOURCES.paperclip, TASKS.reply);
  await assertNoWrites(context, async () => {
    await main(page).getByText(WORK.unsure).waitFor();
    assert.equal(await composer(page, agentField()).inputValue(), SENT.lostFile);
    await workButton(page, WORK.check).click();
    await main(page).getByText(`Na opakovanie prilož tie isté súbory: ${FILE.name}.`).waitFor();
    assert.ok(await again.isDisabled(), 'the message is not repeated without its file');
    await takeThemed(context, 'lost file after the restart');
    await fileInput(main(page)).setInputFiles(CHANGED);
    await toast(page, `Súbor ${FILE.name} nie je ten, ktorý sa posielal.`).waitFor();
    assert.ok(await again.isDisabled(), 'another content is not the same file');
    await fileInput(main(page)).setInputFiles(FILE);
    await main(page).getByRole('button', { name: WORK.again, disabled: false }).waitFor();
  });
  await expectPaperclip(context, 2, () => again.dblclick());
  await main(page).getByText(WORK.unsure).waitFor({ state: 'detached' });
  const [first, second, ...others] = sentWith(context, SENT.lostFile);
  assert.deepEqual(others, []);
  assert.ok(first?.key !== undefined, 'the message carries a request key');
  assert.deepEqual(second, first, 'the repeat after the restart carries the same key');
  const [comment, ...doubled] = commentsWith(context, SENT.lostFile);
  assert.ok(comment !== undefined, 'the message arrived');
  assert.deepEqual(doubled, []);
  const bound = storedFiles(context).filter(({ issueCommentId }) => issueCommentId === comment.id);
  assert.equal(bound.length, 1, 'the message has its file once');
};
