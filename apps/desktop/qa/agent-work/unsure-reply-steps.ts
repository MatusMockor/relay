import assert from 'node:assert/strict';
import { parseJsonOrNull } from '@relay/local-runtime';
import { z } from 'zod';
import type { DeskWrite } from '../agents/paperclip/paperclip-desk';
import { SOURCES } from '../app/names';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import { assertNoWrites, expectPaperclip } from './expect-writes';
import { commentsWith } from './task-reply-steps';
import type { WorkContext } from './work-context';
import { SENT, TASKS } from './work-texts';
import { agentField, composer, main, openWork, settleUnsure, WORK, workButton } from './work-view';

const KeyedSchema = z
  .object({
    body: z.string().optional(),
    comment: z.string().optional(),
    clientRequestId: z.uuid().optional(),
    commentClientRequestId: z.uuid().optional(),
  })
  .transform((sent) => ({
    text: sent.comment ?? sent.body,
    key: sent.commentClientRequestId ?? sent.clientRequestId,
  }));

const sentBy = (write: DeskWrite | undefined) =>
  KeyedSchema.safeParse(parseJsonOrNull(write?.raw ?? '')).data;

export const sentWith = ({ agents }: WorkContext, text: string) =>
  agents.paperclip.writes.map(sentBy).filter((sent) => sent?.text === text);

const assertSent = async ({ page }: WorkContext): Promise<void> => {
  const text = await eventually(
    () => composer(page, agentField()).inputValue(),
    (value) => value === '',
  );
  assert.equal(text, '');
};

const checkLost = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  const field = composer(page, agentField());
  agents.paperclip.lostWrites = 'done';
  await field.fill(SENT.unsure);
  await expectPaperclip(context, 1, () => workButton(page, WORK.send).click());
  await main(page).getByText(WORK.unsure).waitFor();
  assert.equal(await field.inputValue(), SENT.unsure);
  await takeThemed(context, 'paperclip uncertain reply');
  agents.paperclip.recover();
  await assertNoWrites(context, () => settleUnsure(page));
  await assertSent(context);
  assert.equal(commentsWith(context, SENT.unsure).length, 1);
};

const sendAgain = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  agents.paperclip.lostWrites = 'undone';
  await composer(page, agentField()).fill(SENT.again);
  const [first] = await expectPaperclip(context, 1, () => workButton(page, WORK.send).click());
  agents.paperclip.recover();
  await assertNoWrites(context, async () => {
    await workButton(page, WORK.check).click();
    await workButton(page, WORK.again).waitFor();
  });
  const [second] = await expectPaperclip(context, 1, () => workButton(page, WORK.again).dblclick());
  const sent = sentBy(first);
  assert.equal(sent?.text, SENT.again);
  assert.ok(sent.key !== undefined, 'the message carries a request key');
  assert.deepEqual(sentBy(second), sent, 'the second act repeats the message with its key');
  assert.equal(commentsWith(context, SENT.again).length, 1);
};

const repeatUnproven = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  const field = composer(page, agentField());
  agents.paperclip.lostWrites = 'done';
  await field.fill(SENT.noProof);
  const [first] = await expectPaperclip(context, 1, () => workButton(page, WORK.send).click());
  const [stored, ...others] = commentsWith(context, SENT.noProof);
  assert.ok(stored !== undefined, 'the first message arrived');
  assert.deepEqual(others, []);
  agents.paperclip.hidesRequestIds = true;
  agents.paperclip.recover();
  await assertNoWrites(context, async () => {
    await workButton(page, WORK.check).click();
    await workButton(page, WORK.again).waitFor();
  });
  assert.equal(await field.inputValue(), SENT.noProof, 'without a proof the text stays');
  const [second] = await expectPaperclip(context, 1, () => workButton(page, WORK.again).dblclick());
  assert.ok(sentBy(first)?.key !== undefined);
  assert.deepEqual(sentBy(second), sentBy(first));
  assert.deepEqual(
    commentsWith(context, SENT.noProof).map(({ id }) => id),
    [stored.id],
    'the message exists once',
  );
  await assertSent(context);
};

export const settleUnsureReplies = async (context: WorkContext): Promise<void> => {
  const { agents, check, page } = context;
  await openWork(page, SOURCES.paperclip, TASKS.reply);
  await check.attempt('a lost answer is checked and never repeated', () => checkLost(context));
  await check.attempt('a message that did not arrive is sent again by a second act', () =>
    sendAgain(context),
  );
  agents.paperclip.recover();
  await check.attempt('a message that arrived without a proof stays once after a repeat', () =>
    repeatUnproven(context),
  );
  agents.paperclip.recover();
  agents.paperclip.hidesRequestIds = false;
};
