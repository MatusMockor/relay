import assert from 'node:assert/strict';
import { COMPANY_ID } from '@relay/agent-overview/testing';
import { assertNoWrites } from '../agent-work/expect-writes';
import { openedTitle } from '../agent-work/work-view';
import { READY_AGENT } from '../agent-work/work-world';
import { BOARD, deskIssue, deskRun, type DeskIssue } from '../agents/paperclip/paperclip-issue';
import { SOURCES } from '../app/names';
import { openNext } from '../app/places';
import { closeSettings, openSettings, setSwitch } from '../app/settings';
import { takeThemed } from '../capture/themed-shots';
import { eventually } from '../greenmail/eventually';
import type { ShownNotice } from '../guard/guard-client';
import type { FarmContext } from './farm-context';
import { openRow } from './farm-acts';
import { ASKED, NOTICED, PRIVATE_TEXTS } from './farm-texts';
import { reread } from './farm-view';

const JOIN_MS = 12_000;
const QUIET_MS = 8_000;

let code = 300;

const announced = (title: string, more: Partial<DeskIssue>): DeskIssue => {
  code += 1;
  return deskIssue({
    companyId: COMPANY_ID,
    identifier: `ACM-${String(code)}`,
    title,
    description: ASKED.command,
    updatedAt: new Date().toISOString(),
    ...more,
  });
};

const waits = (title: string): DeskIssue =>
  announced(title, { status: 'in_review', assigneeUserId: BOARD });

const fails = (title: string): DeskIssue =>
  announced(title, {
    status: 'in_progress',
    assigneeAgentId: READY_AGENT.id,
    runs: [{ ...deskRun(READY_AGENT.id, 'failed', 0), error: ASKED.command }],
  });

const noticesAfter = async (
  { guard, page }: FarmContext,
  change: () => void,
  expected: number,
): Promise<readonly ShownNotice[]> => {
  const before = (await guard.notices()).length;
  change();
  await reread(page);
  await eventually(
    () => guard.notices(),
    (notices) => notices.length - before >= Math.max(expected, 1),
    expected === 0 ? QUIET_MS : JOIN_MS,
  );
  await reread(page);
  await page.waitForTimeout(expected === 0 ? 0 : QUIET_MS);
  const shown = (await guard.notices()).slice(before);
  assert.equal(shown.length, expected, JSON.stringify(shown));
  return shown;
};

const textOf = ({ title, body }: ShownNotice): string => `${title} ${body}`;

const assertPrivate = (notices: readonly ShownNotice[]): void => {
  const text = notices.map(textOf).join(' ');
  assert.deepEqual(
    PRIVATE_TEXTS.filter((forbidden) => text.includes(forbidden)),
    [],
    'a notice has no command and no message',
  );
};

const announce = async (context: FarmContext, issue: DeskIssue, kind: RegExp): Promise<void> => {
  const [notice] = await noticesAfter(
    context,
    () => context.agents.paperclip.issues.push(issue),
    1,
  );
  assert.ok(notice !== undefined);
  const text = textOf(notice);
  assert.ok(text.includes(SOURCES.paperclip) && text.includes(issue.identifier), text);
  assert.ok(!text.includes(issue.title), 'a notice has no title of the work');
  assert.match(text, kind);
  assertPrivate([notice]);
};

const openFromNotice = async ({ guard, page }: FarmContext): Promise<void> => {
  await openNext(page);
  await guard.clickLastNotice();
  await openedTitle(page, NOTICED.waiting).waitFor();
};

const staySilentWhenOpen = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  const issue = announced(NOTICED.opened, {
    assigneeAgentId: READY_AGENT.id,
    runs: [deskRun(READY_AGENT.id, 'succeeded', 1)],
  });
  agents.paperclip.issues.push(issue);
  await openRow(page, SOURCES.paperclip, NOTICED.opened);
  await page.bringToFront();
  await noticesAfter(
    context,
    () => {
      issue.status = 'in_review';
      issue.assigneeAgentId = null;
      issue.assigneeUserId = BOARD;
      issue.updatedAt = new Date().toISOString();
    },
    0,
  );
};

const joinSeveral = async (context: FarmContext): Promise<void> => {
  const { agents } = context;
  await openNext(context.page);
  const notices = await noticesAfter(
    context,
    () => agents.paperclip.issues.push(...NOTICED.several.map(waits)),
    1,
  );
  assertPrivate(notices);
  assert.match(notices.map(textOf).join(' '), /3/);
};

const surviveOutage = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  agents.paperclip.status = 503;
  await reread(page);
  agents.paperclip.recover();
  await noticesAfter(context, () => agents.paperclip.issues.push(waits(NOTICED.outage)), 0);
};

const turnOff = async (context: FarmContext): Promise<void> => {
  const { agents, page } = context;
  const settings = await openSettings(page, 'notifications');
  for (const name of ['Čaká na mňa', 'Zlyhanie']) {
    await settings
      .getByRole('switch', { name: `Upozorniť: ${name}`, exact: true, checked: true })
      .waitFor();
  }
  await settings
    .getByRole('switch', { name: 'Upozorniť: Dokončenie', exact: true, checked: false })
    .waitFor();
  await settings.getByRole('switch', { name: SOURCES.paperclip }).first().waitFor();
  await takeThemed(context, '8 notification settings');
  await setSwitch(settings, 'Upozorniť: Čaká na mňa', false);
  await closeSettings(page);
  await noticesAfter(context, () => agents.paperclip.issues.push(waits(NOTICED.off)), 0);
  await setSwitch(await openSettings(page, 'notifications'), 'Upozorniť: Čaká na mňa', true);
  await closeSettings(page);
};

const dropNoticed = ({ agents }: FarmContext): void => {
  const titles: readonly string[] = Object.values(NOTICED).flat();
  const { issues } = agents.paperclip;
  issues.splice(0, issues.length, ...issues.filter(({ title }) => !titles.includes(title)));
};

export const notify = async (context: FarmContext): Promise<void> => {
  const { check, guard } = context;
  const steps: readonly (readonly [string, () => Promise<void>])[] = [
    [
      '8 the first reading notifies about nothing',
      async () => {
        assert.deepEqual(await guard.notices(), []);
      },
    ],
    [
      '8 a newly waiting run notifies once',
      () => announce(context, waits(NOTICED.waiting), /Kontrola výsledku/),
    ],
    ['8 a click on the notice opens the run', () => openFromNotice(context)],
    ['8 a newly failed run notifies once', () => announce(context, fails(NOTICED.failed), /zlyh/i)],
    ['8 several changes join into one notice', () => joinSeveral(context)],
    ['8 the run that is open does not notify', () => staySilentWhenOpen(context)],
    ['8 nothing is notified after an outage', () => surviveOutage(context)],
    ['8 a notification can be turned off', () => turnOff(context)],
  ];
  for (const [label, step] of steps) {
    await check.attempt(label, () => assertNoWrites(context, step));
  }
  dropNoticed(context);
};
