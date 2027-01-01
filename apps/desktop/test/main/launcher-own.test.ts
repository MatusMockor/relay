import { readFile } from 'node:fs/promises';
import { FakeT3Server } from '@relay/agent-launch/testing';
import { type LauncherOwnSource, LauncherSourceSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { choiceOf, LauncherHarness, mailSource } from './support/launcher-harness';
import { createTempDir, type TempDir } from './support/temp-dir';

const LAUNCH = 't3_thread_launch';
const TEXT = 'Pridaj export objednávok do CSV.';

const ownSource = (overrides: Partial<LauncherOwnSource> = {}): LauncherOwnSource => ({
  kind: 'own',
  id: 'b4cf0f0e-3e0f-4d6a-9a37-0a1a9e0f5c11',
  text: TEXT,
  writtenAt: '2026-12-29T10:00:00.000Z',
  ...overrides,
});

let dir: TempDir;
let t3: FakeT3Server;
let harness: LauncherHarness;

const preferred = async () => {
  const options = await harness.call('local.launcher.ownOptions');
  return options.status === 'ready' ? options.preferred : options;
};

beforeEach(async () => {
  dir = await createTempDir();
  t3 = await FakeT3Server.start();
  harness = new LauncherHarness(dir, t3);
  await harness.enable();
  await harness.signIn();
});

afterEach(async () => {
  await t3.stop();
  await dir.remove();
});

describe('launch of an instruction the owner typed', () => {
  it('starts a supervised thread with the instruction as the task', async () => {
    const draft = await harness.open(ownSource());
    const result = await harness.launch(draft);
    const [thread] = t3.threads;

    expect(result.outcome).toMatchObject({ status: 'started', threadId: thread?.threadId });
    expect(thread).toMatchObject({
      title: TEXT,
      runtimeMode: 'approval-required',
      workspaceStrategy: { type: 'root' },
    });
    expect(thread?.message).toContain(`Zadanie od používateľa:\n${TEXT}\n`);
    expect(thread?.message).not.toContain('zdrojove-spravy');
  });

  it('offers the choice of the last typed launch, whatever a mail used since', async () => {
    expect(await preferred()).toBeNull();
    const own = choiceOf({ action: 'propose' });
    await harness.launch(await harness.open(ownSource()), own, { remember: true });
    await harness.launch(await harness.open(mailSource()));
    harness.restart();

    expect(await preferred()).toEqual(own);
  });

  it('asks before a second start of the same writing, also after a restart', async () => {
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 8 });
    const first = await harness.launch(await harness.open(ownSource()));
    harness.clock.advance(1000);
    harness.restart();
    const reopened = await harness.open(ownSource({ text: `${TEXT} Aj s hlavičkou.` }));
    const second = await harness.launch(reopened);

    expect([first.outcome, second.outcome]).toMatchObject([
      { reason: 'uncertain' },
      { reason: 'uncertain' },
    ]);
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);

    const { draftId } = reopened;
    expect(await harness.call('local.launcher.reconcile', { draftId })).toMatchObject({
      unsettled: { reason: 'uncertain', repeatRisk: 'none' },
    });
    const continued = await harness.call('local.launcher.continueLaunch', {
      draftId,
      acceptedRisk: 'none',
    });
    expect(continued.outcome).toMatchObject({ status: 'started' });
    expect(t3.threads).toHaveLength(1);
  });

  it('keeps an unconfirmed writing uncertain while nobody is signed in', async () => {
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 6 });
    await harness.launch(await harness.open(ownSource()));
    await harness.call('local.launcher.signOut');
    const { draftId } = await harness.open(ownSource());

    expect(await harness.call('local.launcher.reconcile', { draftId })).toMatchObject({
      started: null,
      unsettled: { reason: 'sign-in-required' },
    });
    expect(
      await harness.call('local.launcher.continueLaunch', { draftId, acceptedRisk: 'none' }),
    ).toMatchObject({
      outcome: { status: 'failed', reason: 'sign-in-required' },
    });
  });

  it('needs a sign-in for the choices and keeps the text off the disk', async () => {
    await harness.launch(await harness.open(ownSource()), choiceOf(), { remember: true });
    await harness.call('local.launcher.signOut');
    const stored = await Promise.all(
      ['launcher-records.json', 'launcher-preferences.json'].map((name) =>
        readFile(dir.file(name), 'utf8'),
      ),
    );

    expect(await preferred()).toMatchObject({ status: 'failed', reason: 'sign-in-required' });
    expect(stored[0]).toContain('"kind": "own"');
    expect(stored.join('')).not.toContain('Pridaj export');
  });

  it('refuses an empty instruction and a hidden T3 Code', async () => {
    expect(LauncherSourceSchema.safeParse(ownSource({ text: ' \n ' })).success).toBe(false);
    await harness.enable(false);

    expect(await harness.request('local.launcher.ownOptions')).toMatchObject({
      ok: false,
      error: { code: 'forbidden' },
    });
  });
});
