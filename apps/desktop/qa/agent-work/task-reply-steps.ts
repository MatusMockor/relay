import assert from 'node:assert/strict';
import { AGENT_ID } from '@relay/agent-overview/testing';
import { parseJsonOrNull } from '@relay/local-runtime';
import { z } from 'zod';
import type { DeskWrite } from '../agents/paperclip/paperclip-desk';
import { agentComment } from '../agents/paperclip/paperclip-issue';
import { holdKey } from '../app/held-key';
import { SOURCES } from '../app/names';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import { assertNoWrites, expectPaperclip } from './expect-writes';
import type { WorkContext } from './work-context';
import { SENT, TASKS } from './work-texts';
import { agentField, composer, main, openWork, settleUnsure, WORK, workButton } from './work-view';

const ANSWER = 'Cenu za rok som doplnil do porovnania.';
const LIVE_MS = 30_000;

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

const commentsWith = ({ agents }: WorkContext, text: string) =>
  agents.paperclip.issue('ACM-7')?.comments.filter(({ body }) => body === text) ?? [];

const replyTwice = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  const field = composer(page, agentField());
  await openWork(page, SOURCES.paperclip, TASKS.reply);
  await assertNoWrites(context, async () => {
    await field.fill(SENT.reply);
    await field.press('Shift+Enter');
  });
  await field.fill(SENT.reply);
  await expectPaperclip(context, 1, () => workButton(page, WORK.send).dblclick());
  assert.equal(commentsWith(context, SENT.reply).length, 1);
  await main(page).getByText(SENT.reply).first().waitFor();
  assert.equal(await field.inputValue(), '');
};

const holdEnter = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  await composer(page, agentField()).fill(SENT.held);
  await expectPaperclip(context, 1, () => holdKey(page, 'Enter'));
  assert.equal(commentsWith(context, SENT.held).length, 1);
};

const receiveAnswer = async ({ agents, page }: WorkContext): Promise<void> => {
  const issue = agents.paperclip.issue('ACM-7');
  const now = new Date().toISOString();
  issue?.comments.push(agentComment(AGENT_ID, ANSWER, now));
  Object.assign(issue ?? {}, { updatedAt: now });
  await main(page).getByText(ANSWER).first().waitFor({ timeout: LIVE_MS });
};

const sendFile = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await main(page)
    .locator('input[type="file"]')
    .setInputFiles({
      name: 'podklady.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Ukážkové podklady'),
    });
  await main(page).getByText('podklady.txt').first().waitFor();
  await composer(page, agentField()).fill(SENT.file);
  await expectPaperclip(context, 2, () => workButton(page, WORK.send).click());
  const [comment] = commentsWith(context, SENT.file);
  const file = agents.paperclip.issue('ACM-7')?.files[0];
  assert.equal(file?.originalFilename, 'podklady.txt');
  assert.equal(file.issueCommentId, comment?.id);
  await main(page)
    .getByRole('button', { name: /^Otvoriť podklady\.txt/ })
    .waitFor();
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
  assert.equal(
    await eventually(
      () => field.inputValue(),
      (text) => text === '',
    ),
    '',
  );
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

export const replyToTasks = async (context: WorkContext): Promise<void> => {
  const { agents, check } = context;
  await check.attempt('a double click on send makes one request', () => replyTwice(context));
  await check.attempt('a held Enter in the composer sends once', () => holdEnter(context));
  await check.attempt('an answer of the agent appears by itself', () => receiveAnswer(context));
  await check.attempt('a file leaves with its message', () => sendFile(context));
  await check.attempt('a lost answer is checked and never repeated', () => checkLost(context));
  await check.attempt('a message that did not arrive is sent again by a second act', () =>
    sendAgain(context),
  );
  agents.paperclip.recover();
};
