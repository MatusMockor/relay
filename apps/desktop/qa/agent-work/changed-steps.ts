import assert from 'node:assert/strict';
import { type DeskIssue, deskRun, finishRun } from '../agents/paperclip/paperclip-issue';
import { SOURCES } from '../app/names';
import { toast } from '../app/toasts';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import { assertNoWrites, expectPaperclip } from './expect-writes';
import type { WorkContext } from './work-context';
import { SENT, TASKS } from './work-texts';
import {
  agentField,
  composer,
  main,
  openWork,
  refusedDecision,
  waitingBar,
  WORK,
  workButton,
} from './work-view';
import { READY_AGENT } from './work-world';

const READ_MS = 15_000;
const ANSWERED_MS = 300;

const changeAfterRead = async (
  { agents, page }: WorkContext,
  identifier: string,
  change: (issue: DeskIssue) => void,
): Promise<DeskIssue> => {
  const { paperclip } = agents;
  const issue = paperclip.issue(identifier);
  assert.ok(issue !== undefined, `${identifier} exists`);
  const reads = () =>
    Promise.resolve(
      paperclip.requests.filter((request) => request === `GET /api/issues/${issue.id}`).length,
    );
  const before = await reads();
  const after = await eventually(reads, (count) => count > before, READ_MS);
  assert.ok(after > before, 'the open task is read again');
  await page.waitForTimeout(ANSWERED_MS);
  change(issue);
  issue.updatedAt = new Date().toISOString();
  return issue;
};

const stopOtherWork = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  const next = deskRun(READY_AGENT.id, 'running', 0);
  await openWork(page, SOURCES.paperclip, TASKS.stopped);
  await workButton(page, WORK.stop).waitFor();
  await assertNoWrites(context, async () => {
    await changeAfterRead(context, 'ACM-9', ({ runs }) => {
      runs.forEach((run) => {
        finishRun(run, 'succeeded');
      });
      runs.push(next);
    });
    await workButton(page, WORK.stop).click();
    await toast(page, 'nič sa nezastavilo').waitFor();
  });
  assert.equal(next.finishedAt, null, 'the newer work goes on');
  const [cancelled] = await expectPaperclip(context, 1, () => workButton(page, WORK.stop).click());
  assert.equal(cancelled?.path, `/api/heartbeat-runs/${next.id}/cancel`);
  await workButton(page, WORK.stop).waitFor({ state: 'detached' });
};

const replyToClosed = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  const field = composer(page, agentField());
  await openWork(page, SOURCES.paperclip, TASKS.closed);
  await field.fill(SENT.reopened);
  const meaning = main(page).getByText('Medzitým sa zmenilo, čo správa urobí.');
  await assertNoWrites(context, async () => {
    await changeAfterRead(context, 'ACM-10', (issue) => {
      issue.status = 'done';
    });
    await workButton(page, WORK.send).click();
    await main(page).getByText('Správa sa neodoslala:').waitFor();
    await meaning.waitFor();
    await main(page).getByText('Tvoja správa úlohu znova otvorí').waitFor();
    assert.equal(await field.inputValue(), SENT.reopened);
    assert.ok(await workButton(page, WORK.send).isDisabled(), 'the new meaning is read first');
    await context.screenshot('paperclip changed meaning');
    await workButton(page, WORK.seen).click();
    await meaning.waitFor({ state: 'detached' });
  });
  await expectPaperclip(context, 1, () => workButton(page, WORK.send).click());
  const issue = context.agents.paperclip.issue('ACM-10');
  assert.equal(issue?.status, 'todo');
  assert.equal(issue.comments.filter(({ body }) => body === SENT.reopened).length, 1);
};

const approveWithdrawn = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  await openWork(page, SOURCES.paperclip, TASKS.withdrawn);
  await workButton(page, WORK.approve).waitFor();
  await assertNoWrites(context, async () => {
    const issue = await changeAfterRead(context, 'ACM-11', (task) => {
      Object.assign(task, {
        status: 'todo',
        assigneeAgentId: READY_AGENT.id,
        assigneeUserId: null,
      });
    });
    await workButton(page, WORK.approve).dblclick();
    const refused = refusedDecision(page);
    await refused.waitFor();
    assert.match(
      await refused.getByRole('alert').innerText(),
      /^Neodoslané rozhodnutie: Schváliť\. Úloha sa medzitým zmenila/,
    );
    await composer(page, agentField()).waitFor();
    assert.equal(await workButton(page, WORK.approve).count(), 0);
    await takeThemed(context, 'paperclip approval refused');
    await changeAfterRead(context, 'ACM-11', () => undefined);
    assert.ok(await refused.isVisible(), 'the refusal stays until the owner confirms it');
    await refused.getByRole('button', { name: WORK.seen, exact: true }).click();
    await waitingBar(page).waitFor({ state: 'detached' });
    assert.equal(issue.status, 'todo', 'the returned task is not closed');
  });
};

export const actOnChanged = async (context: WorkContext): Promise<void> => {
  const { check } = context;
  await check.attempt('a stop never reaches work that started later', () => stopOtherWork(context));
  await check.attempt('a reply to a task closed meanwhile waits for a new look', () =>
    replyToClosed(context),
  );
  await check.attempt('an approval of a task taken back meanwhile sends nothing', () =>
    approveWithdrawn(context),
  );
};
