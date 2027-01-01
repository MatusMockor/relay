import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { SOURCES } from '../app/names';
import { closeSettings, openSettings } from '../app/settings';
import { signInHermes } from '../app/source-forms';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import { assertNoWrites, expectHermes } from './expect-writes';
import { sendToHermes, talkOf } from './talk-steps';
import type { WorkContext } from './work-context';
import { KEPT, SAID, SENT, TALKS, TASKS } from './work-texts';
import {
  agentField,
  composer,
  lostTalk,
  lostTask,
  main,
  openWork,
  settleUnsure,
  signInNotice,
  WORK,
  workButton,
} from './work-view';

const BACK_MS = 60_000;

const shownTimes = async ({ page }: WorkContext, text: string): Promise<number> =>
  (await main(page).innerText()).split(text).length - 1;

const loseHermes = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  const talk = talkOf(context);
  const field = composer(page, WORK.hermesField);
  await openWork(page, SOURCES.hermes, TALKS.live);
  await sendToHermes(context, `${SENT.hermes} Po tretíkrát.`);
  talk.writes(`${SAID.begun} `);
  await main(page).getByText(SAID.begun).first().waitFor();
  await assertNoWrites(context, async () => {
    await field.fill(KEPT.hermes);
    agents.hermes.setReachable(false);
    talk.writes(`${SAID.missed} `);
    await lostTalk(page).waitFor({ timeout: BACK_MS });
    await takeThemed(context, 'hermes connection lost');
    assert.equal(await field.inputValue(), KEPT.hermes);
    agents.hermes.setReachable(true);
    await main(page).getByText(SAID.missed).first().waitFor({ timeout: BACK_MS });
    talk.writes(SAID.after);
    await main(page).getByText(SAID.after).first().waitFor();
  });
  talk.completes();
  await workButton(page, WORK.stop).waitFor({ state: 'detached' });
  await main(page)
    .getByText(`${SAID.begun} ${SAID.missed} ${SAID.after}`, { exact: true })
    .waitFor();
  assert.equal(await shownTimes(context, SAID.begun), 1, 'no text twice');
  assert.equal(await field.inputValue(), KEPT.hermes);
};

const loseAnswer = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  const field = composer(page, WORK.hermesField);
  await field.fill(SENT.hermesLost);
  agents.hermes.lostWrite = 'prompt.submit';
  await expectHermes(context, ['prompt.submit'], () => workButton(page, WORK.send).click());
  agents.hermes.lostWrite = null;
  await assertNoWrites(context, () => settleUnsure(page));
  assert.equal(
    await eventually(
      () => field.inputValue(),
      (text) => text === '',
    ),
    '',
  );
  const arrived = talkOf(context).rows.filter(({ text }) => text === SENT.hermesLost);
  assert.equal(arrived.length, 1, 'the message is in the conversation once');
  await main(page).getByText(SENT.hermesLost, { exact: true }).waitFor();
  talkOf(context).completes();
};

const expireSignIn = async (context: WorkContext): Promise<void> => {
  const { agents, guard, page } = context;
  const field = composer(page, WORK.hermesField);
  await field.fill(KEPT.hermes);
  agents.hermes.signIn.expire();
  agents.hermes.dropConnections();
  const expired = signInNotice(page);
  await expired.waitFor({ timeout: BACK_MS });
  await takeThemed(context, 'hermes sign-in expired');
  assert.equal(await field.inputValue(), KEPT.hermes);
  await expired.getByRole('button', { name: 'Prihlásiť', exact: true }).click();
  await signInHermes(await openSettings(page, 'hermes'), guard);
  await closeSettings(page);
  await expired.waitFor({ state: 'detached', timeout: BACK_MS });
  const talk = talkOf(context);
  talk.submit(randomUUID(), SAID.elsewhere);
  talk.writes(SAID.signedIn);
  await main(page).getByText(SAID.signedIn).first().waitFor();
  await main(page).getByText(SAID.elsewhere).first().waitFor();
  talk.completes();
  await workButton(page, WORK.stop).waitFor({ state: 'detached' });
  assert.equal(await field.inputValue(), KEPT.hermes);
};

const losePaperclip = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  const field = composer(page, agentField());
  await openWork(page, SOURCES.paperclip, TASKS.review);
  await assertNoWrites(context, async () => {
    await field.fill(KEPT.paperclip);
    agents.paperclip.status = 503;
    await lostTask(page).waitFor({ timeout: BACK_MS });
    await context.screenshot('paperclip connection lost');
    agents.paperclip.status = 200;
    await lostTask(page).waitFor({ state: 'detached', timeout: BACK_MS });
  });
  assert.equal(await field.inputValue(), KEPT.paperclip);
};

export const surviveOutages = async (context: WorkContext): Promise<void> => {
  const { agents, check } = context;
  await check.attempt('a lost Hermes connection keeps the text and catches up', () =>
    loseHermes(context),
  );
  agents.hermes.setReachable(true);
  await check.attempt('a message with a lost answer is never sent twice', () =>
    loseAnswer(context),
  );
  agents.hermes.lostWrite = null;
  await check.attempt('an expired sign-in keeps the text and the run recovers', () =>
    expireSignIn(context),
  );
  await check.attempt('an unreachable Paperclip keeps the text', () => losePaperclip(context));
  agents.paperclip.status = 200;
};
