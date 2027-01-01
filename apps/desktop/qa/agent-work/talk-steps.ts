import assert from 'node:assert/strict';
import { SOURCES } from '../app/names';
import { takeThemed } from '../capture/themed-shots';
import type { HermesConversation } from '../agents/hermes/hermes-conversation';
import { assertNoWrites, expectHermes } from './expect-writes';
import type { WorkContext } from './work-context';
import { SENT, TALKS } from './work-texts';
import { composer, main, openWork, waitingBar, WORK, workButton } from './work-view';

const COMMAND = 'rm -rf /tmp/stare-zalohy';
const SCROLLS = 60;

export const talkOf = ({ agents }: WorkContext, id = 'hermes-3'): HermesConversation => {
  const talk = agents.hermes.conversations.find((conversation) => conversation.id === id);
  assert.ok(talk !== undefined, `${id} exists`);
  return talk;
};

export const sendToHermes = async (context: WorkContext, text: string): Promise<void> => {
  const { page } = context;
  await composer(page, WORK.hermesField).fill(text);
  await expectHermes(context, ['prompt.submit'], () => workButton(page, WORK.send).dblclick());
  await main(page).getByText(text).first().waitFor();
};

const followAnswer = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  const talk = talkOf(context);
  await openWork(page, SOURCES.hermes, TALKS.live);
  await main(page).getByText('druhom disku').waitFor();
  await sendToHermes(context, SENT.hermes);
  talk.writes('Pozerám sa na **posledný');
  await main(page).getByText('posledný').first().waitFor();
  talk.writes(' beh**.');
  await main(page).getByText('posledný beh').first().waitFor();
  talk.usesTool('read_file', '/var/log/zaloha.log');
  talk.usesTool('read_file', '/var/log/zaloha-stara.log');
  await workButton(page, WORK.details).first().click();
  await main(page).getByText('/var/log/zaloha.log').first().waitFor();
  await takeThemed(context, 'hermes live answer');
};

const allowOnce = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  const talk = talkOf(context);
  talk.asksPermission(COMMAND, 'Zmaže staré zálohy.');
  await waitingBar(page).getByText(COMMAND).waitFor();
  assert.deepEqual(await waitingBar(page).getByRole('button').allInnerTexts(), [
    WORK.deny,
    WORK.allow,
  ]);
  await takeThemed(context, 'hermes permission');
  const [answer] = await expectHermes(context, ['approval.respond'], () =>
    workButton(page, WORK.allow).dblclick(),
  );
  assert.equal(answer?.params.choice, 'once');
  await waitingBar(page).waitFor({ state: 'detached' });
  talk.asksPermission(COMMAND, 'Zmaže staré zálohy.');
  const [refusal] = await expectHermes(context, ['approval.respond'], () =>
    workButton(page, WORK.deny).click(),
  );
  assert.equal(refusal?.params.choice, 'deny');
  talk.writes('Hotovo, záloha je v poriadku.');
  talk.completes();
  await workButton(page, WORK.stop).waitFor({ state: 'detached' });
  await main(page).getByText('Hotovo, záloha je v poriadku.').first().waitFor();
};

const answerAndStop = async (context: WorkContext): Promise<void> => {
  const { page } = context;
  const talk = talkOf(context);
  await sendToHermes(context, `${SENT.hermes} Ešte raz.`);
  talk.asksQuestion('Ktorú zálohu skontrolovať?', ['Dennú', 'Týždennú']);
  await expectHermes(context, ['clarify.respond'], () => workButton(page, 'Týždennú').dblclick());
  assert.deepEqual(talk.answers.at(-1), { answer: 'Týždennú' });
  talk.writes('Začínam kontrolu');
  await expectHermes(context, ['session.interrupt'], () => workButton(page, WORK.stop).dblclick());
  assert.equal(talk.isRunning, false);
  await workButton(page, WORK.stop).waitFor({ state: 'detached' });
  await context.screenshot('hermes stopped');
};

const readOlder = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  const olderReads = (): number =>
    agents.hermes.calls.filter(
      ({ method, params }) => method === 'session.transcript' && params.cursor !== undefined,
    ).length;
  const before = olderReads();
  await openWork(page, SOURCES.hermes, TALKS.long);
  await main(page).getByText(TALKS.lastOfLong).waitFor();
  await main(page).getByText(TALKS.lastOfLong).hover();
  const first = main(page).getByText(TALKS.firstOfLong);
  assert.equal(await first.count(), 0, 'the oldest message is not loaded yet');
  for (let turn = 0; turn < SCROLLS && (await first.count()) === 0; turn += 1) {
    await page.mouse.wheel(0, -4_000);
    await page.waitForTimeout(250);
  }
  await first.waitFor();
  assert.ok(olderReads() > before, 'older pages are read by a cursor');
};

export const talkToHermes = async (context: WorkContext): Promise<void> => {
  const { check } = context;
  await check.attempt('an answer streams into the conversation', () => followAnswer(context));
  await check.attempt('a permission is given or refused once', () => allowOnce(context));
  await check.attempt('a question is answered and the work is stopped once', () =>
    answerAndStop(context),
  );
  await check.attempt('older messages load on demand', () =>
    assertNoWrites(context, () => readOlder(context)),
  );
};
