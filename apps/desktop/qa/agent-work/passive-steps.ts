import assert from 'node:assert/strict';
import { SOURCES } from '../app/names';
import { openAllAgents } from '../app/places';
import { assertNoWrites } from './expect-writes';
import { talkOf } from './talk-steps';
import type { WorkContext } from './work-context';
import { SAID, TALKS } from './work-texts';
import { main, openWork, waitingBar, WORK, workButton } from './work-view';

const LEAVING_MS = 1_000;
const QUIET_MS = 4_000;
const COMMAND = 'cat /var/log/prehlad.log';

const READS: readonly string[] = [
  'profiles.list',
  'session.active_list',
  'session.events.since',
  'session.list',
  'session.transcript',
];

const watchOnly = async (context: WorkContext): Promise<void> => {
  const { agents, page } = context;
  const { calls } = agents.hermes;
  const talk = talkOf(context, 'hermes-1');
  const before = calls.length;
  await openWork(page, SOURCES.hermes, TALKS.running);
  await workButton(page, WORK.stop).waitFor();
  talk.writes(SAID.running);
  await main(page).getByText(SAID.running).first().waitFor();
  talk.asksPermission(COMMAND, 'Prečíta záznam.');
  await waitingBar(page).getByText(COMMAND).waitFor();
  await openAllAgents(page);
  await page.waitForTimeout(LEAVING_MS);
  const readsOfTalk = (): number =>
    calls.filter(({ params }) => params.session_id === talk.id).length;
  const left = readsOfTalk();
  await page.waitForTimeout(QUIET_MS);
  assert.equal(readsOfTalk(), left, 'a conversation that was left is not read any more');
  const made = new Set(calls.slice(before).map(({ method }) => method));
  assert.ok(made.has('session.events.since'), 'the running conversation is followed');
  assert.deepEqual(
    [...made].filter((method) => !READS.includes(method)),
    [],
    'looking at a conversation changes nothing in Hermes',
  );
  assert.equal(talk.viewers, 0);
};

export const watchHermes = async (context: WorkContext): Promise<void> => {
  await context.check.attempt('opening and leaving a conversation only reads', () =>
    assertNoWrites(context, () => watchOnly(context)),
  );
  talkOf(context, 'hermes-1').completes();
};
