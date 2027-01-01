import assert from 'node:assert/strict';
import { SOURCES } from '../app/names';
import { openAllAgents } from '../app/places';
import { assertNoWrites } from './expect-writes';
import { talkOf } from './talk-steps';
import type { WorkContext } from './work-context';
import { TALKS } from './work-texts';
import { main, openWork, waitingBar, WORK, workButton } from './work-view';

const LEFT_MS = 3_000;
const WRITTEN = 'Ranný prehľad začína poštou.';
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
  talk.writes(WRITTEN);
  await main(page).getByText(WRITTEN).first().waitFor();
  talk.asksPermission(COMMAND, 'Prečíta záznam.');
  await waitingBar(page).getByText(COMMAND).waitFor();
  await openAllAgents(page);
  await page.waitForTimeout(LEFT_MS);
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
