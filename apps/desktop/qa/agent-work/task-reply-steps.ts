import assert from 'node:assert/strict';
import { AGENT_ID } from '@relay/agent-overview/testing';
import { agentComment } from '../agents/paperclip/paperclip-issue';
import { holdKey } from '../app/held-key';
import { SOURCES } from '../app/names';
import { assertNoWrites, expectPaperclip } from './expect-writes';
import { refuseEmptyFiles } from './empty-file-steps';
import type { WorkContext } from './work-context';
import { SENT, TASKS } from './work-texts';
import { agentField, composer, fileInput, main, openWork, WORK, workButton } from './work-view';

const ANSWER = 'Cenu za rok som doplnil do porovnania.';
const LIVE_MS = 30_000;

export const commentsWith = ({ agents }: WorkContext, text: string) =>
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
  await fileInput(main(page)).setInputFiles({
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

export const replyToTasks = async (context: WorkContext): Promise<void> => {
  const { check } = context;
  await check.attempt('a double click on send makes one request', () => replyTwice(context));
  await check.attempt('a held Enter in the composer sends once', () => holdEnter(context));
  await check.attempt('an answer of the agent appears by itself', () => receiveAnswer(context));
  await check.attempt('a file leaves with its message', () => sendFile(context));
  await refuseEmptyFiles(context);
};
