import assert from 'node:assert/strict';
import { assertNoWrites, expectPaperclip } from '../agent-work/expect-writes';
import {
  agentField,
  composer,
  fileInput,
  main,
  waitingBar,
  WORK,
  workButton,
} from '../agent-work/work-view';
import { SOURCES } from '../app/names';
import { takeInEverySize } from '../capture/small-window-shots';
import type { FarmContext } from './farm-context';
import { openRow, taskCalled } from './farm-acts';
import { ASKED, CONTENTS, TYPED, WAITING } from './farm-texts';
import { button, FARM } from './farm-view';
import { stockWaiting } from './farm-waiting';

const FILE = {
  name: 'podklady.txt',
  mimeType: 'text/plain',
  buffer: Buffer.from('Podklady k cenníku.'),
};

const quoteAgent = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await openRow(page, SOURCES.paperclip, WAITING.news);
  const bar = waitingBar(page);
  await bar.getByText(ASKED.publish).waitFor();
  await bar
    .getByText(
      `Agent k tomu píše: prijatie = „${ASKED.publishAccept}“, odmietnutie = „${ASKED.publishReject}“`,
    )
    .waitFor();
  const text = await bar.innerText();
  assert.ok(!/znamená/.test(text), text);
  for (const name of [FARM.accept, FARM.reject]) {
    await button(bar, name).waitFor();
  }
  await takeInEverySize(context, '5 confirmation');
};

const putAside = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await openRow(page, SOURCES.paperclip, WAITING.prices);
  await composer(page, agentField()).fill(TYPED.unsent);
  await fileInput(main(page)).first().setInputFiles([FILE]);
  await main(page).getByText(FILE.name).first().waitFor();
  await workButton(page, WORK.giveBack).click();
  await main(page).getByText(FARM.returning).first().waitFor();
  const reason = composer(page, WORK.giveBackField);
  assert.equal(await reason.inputValue(), '', 'the unsent message is put aside');
  const approve = workButton(page, WORK.approve);
  assert.ok((await approve.count()) === 0 || (await approve.isDisabled()), 'no active approval');
  await takeInEverySize(context, '5 returning');
};

const comeBack = async ({ page }: FarmContext): Promise<void> => {
  assert.equal(await composer(page, agentField()).inputValue(), TYPED.unsent);
  await main(page).getByText(FILE.name).first().waitFor();
};

const cancelReturn = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await composer(page, WORK.giveBackField).fill(TYPED.returned);
  await workButton(page, FARM.cancelReturn).click();
  await comeBack(context);
};

const returnOnce = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  await workButton(page, WORK.giveBack).click();
  await composer(page, WORK.giveBackField).fill(TYPED.returned);
  const [write] = await expectPaperclip(context, 1, () =>
    workButton(page, WORK.giveBackSend).dblclick(),
  );
  assert.ok(!(write?.raw ?? '').includes(TYPED.unsent), 'only the reason is sent');
  assert.equal(taskCalled(agents, WAITING.prices).comments.at(-1)?.body, TYPED.returned);
  await comeBack(context);
  await composer(page, agentField()).fill('');
};

const decideOverDocument = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  stockWaiting(agents);
  await openRow(page, SOURCES.paperclip, WAITING.prices);
  await main(page)
    .getByRole('button', { name: new RegExp(CONTENTS.report) })
    .last()
    .click();
  const document = page.getByRole('region', { name: CONTENTS.report });
  await document.getByText('Opis služby.').first().waitFor();
  await takeInEverySize(context, '5 decision over a document');
  await expectPaperclip(context, 1, () => workButton(page, WORK.approve).click());
  assert.equal(taskCalled(agents, WAITING.prices).status, 'done');
};

export const decideClearly = async (context: FarmContext): Promise<void> => {
  const { agents, check } = context;
  stockWaiting(agents);
  await check.attempt("5 a confirmation has fixed words and quotes the agent's own", () =>
    assertNoWrites(context, () => quoteAgent(context)),
  );
  await check.attempt('5 a reason puts the unsent message and its file aside', () =>
    assertNoWrites(context, () => putAside(context)),
  );
  await check.attempt('5 a cancelled return brings the message and its file back', () =>
    assertNoWrites(context, () => cancelReturn(context)),
  );
  await check.attempt('5 a return sends only the reason and brings the message back', () =>
    returnOnce(context),
  );
  await check.attempt('5 the decision bar works above an opened document', () =>
    decideOverDocument(context),
  );
};
