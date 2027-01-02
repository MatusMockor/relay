import assert from 'node:assert/strict';
import { parseJsonOrNull } from '@relay/local-runtime';
import { AnswersSchema } from '../agents/paperclip/paperclip-interactions';
import { SOURCES } from '../app/names';
import { takeThemed } from '../capture/themed-shots';
import { assertNoWrites, expectPaperclip } from './expect-writes';
import type { WorkContext } from './work-context';
import { ASKED, SENT, TASKS } from './work-texts';
import {
  agentField,
  choose,
  composer,
  main,
  openWork,
  side,
  waitingBar,
  WORK,
  workButton,
} from './work-view';
import { PAUSED_AGENT, READY_AGENT } from './work-world';

const returnTask = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  const field = composer(page, WORK.giveBackField);
  await openWork(page, SOURCES.paperclip, TASKS.review);
  await assertNoWrites(context, async () => {
    await workButton(page, WORK.giveBack).click();
    await field.waitFor();
    assert.ok(await field.evaluate((element) => element === document.activeElement));
    await takeThemed(context, 'paperclip return');
    await workButton(page, WORK.giveBackCancel).click();
    await composer(page, agentField()).waitFor();
    await workButton(page, WORK.giveBack).click();
    await field.fill('   ');
    await field.press('Enter');
    assert.ok(await workButton(page, WORK.giveBackSend).isDisabled(), 'a return needs a text');
  });
  await field.fill(SENT.returned);
  await expectPaperclip(context, 1, () => workButton(page, WORK.giveBackSend).dblclick());
  const issue = agents.paperclip.issue('ACM-2');
  assert.equal(issue?.status, 'todo');
  assert.equal(issue.assigneeAgentId, READY_AGENT.id);
  assert.equal(issue.comments.at(-1)?.body, SENT.returned);
  await waitingBar(page).waitFor({ state: 'detached' });
};

const approveTask = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await openWork(page, SOURCES.paperclip, TASKS.approve);
  await expectPaperclip(context, 1, () => workButton(page, WORK.approve).dblclick());
  assert.equal(agents.paperclip.issue('ACM-3')?.status, 'done');
  await waitingBar(page).waitFor({ state: 'detached' });
  await context.screenshot('paperclip approved');
};

const answerQuestion = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await openWork(page, SOURCES.paperclip, TASKS.asking);
  await waitingBar(page).getByText(ASKED.question).waitFor();
  await takeThemed(context, 'paperclip question');
  const [answer] = await expectPaperclip(context, 1, () => choose(page, ASKED.choice));
  const { data } = AnswersSchema.safeParse(parseJsonOrNull(answer?.raw ?? ''));
  assert.deepEqual(
    data?.answers.map(({ questionId, optionIds }) => [questionId, optionIds]),
    [['color', ['blue']]],
  );
  assert.equal(agents.paperclip.issue('ACM-5')?.interactions[0]?.status, 'answered');
  await waitingBar(page).waitFor({ state: 'detached' });
};

const confirmInFixedWords = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await openWork(page, SOURCES.paperclip, TASKS.confirm);
  await waitingBar(page).getByText(ASKED.confirm).waitFor();
  assert.deepEqual(await waitingBar(page).getByRole('button').allInnerTexts(), [
    WORK.reject,
    WORK.accept,
  ]);
  await waitingBar(page).getByText(`${WORK.accept} znamená`).waitFor();
  await takeThemed(context, 'paperclip confirmation');
  const [answer] = await expectPaperclip(context, 1, () =>
    workButton(page, WORK.accept).dblclick(),
  );
  assert.match(answer?.path ?? '', /\/accept$/);
  assert.equal(agents.paperclip.issue('ACM-8')?.interactions[0]?.status, 'accepted');
  await waitingBar(page).waitFor({ state: 'detached' });
};

const startAgent = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  await openWork(page, SOURCES.paperclip, TASKS.paused);
  await side(page).getByText(WORK.paused).waitFor();
  await takeThemed(context, 'paperclip paused agent');
  const [resumed] = await expectPaperclip(context, 1, () =>
    side(page).getByRole('button', { name: WORK.resume, exact: true }).dblclick(),
  );
  assert.equal(resumed?.path, `/api/agents/${PAUSED_AGENT.id}/resume`);
  assert.equal(agents.paperclip.agent(PAUSED_AGENT.id)?.status, 'idle');
  await side(page).getByText(WORK.paused).waitFor({ state: 'detached', timeout: 30_000 });
  await main(page).waitFor();
};

export const decideTasks = async (context: WorkContext): Promise<void> => {
  const { check } = context;
  await check.attempt('a task is returned once and only with a text', () => returnTask(context));
  await check.attempt('a task is approved once', () => approveTask(context));
  await check.attempt('a question is answered once by its choice', () => answerQuestion(context));
  await check.attempt('a confirmation is given once by a button with fixed words', () =>
    confirmInFixedWords(context),
  );
  await check.attempt('a paused agent is started once', () => startAgent(context));
};
