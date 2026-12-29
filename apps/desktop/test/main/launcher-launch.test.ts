import { FakeT3Server, fakeProject, PNG_IMAGE } from '@relay/agent-launch/testing';
import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  choiceOf,
  LauncherHarness,
  mailMessage,
  mailSource,
  slackMessage,
  slackSource,
} from './support/launcher-harness';
import { createTempDir, type TempDir } from './support/temp-dir';

const LAUNCH = 't3_thread_launch';

let dir: TempDir;
let t3: FakeT3Server;
let harness: LauncherHarness;

const preferredFor = async (source = slackSource()) => {
  const { draftId } = await harness.open(source);
  const options = await harness.call('local.launcher.options', { draftId });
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

describe('launcher options', () => {
  it('lists machines, projects, agents and only the actions the access allows', async () => {
    t3.linkMachine({ environmentId: 'env-mac', label: 'Mac', status: 'unreachable' });
    const { draftId } = await harness.open();

    const options = await harness.call('local.launcher.options', { draftId });
    const catalog = await harness.call('local.launcher.catalog', { environmentId: 'env-local' });

    expect(options).toMatchObject({
      status: 'ready',
      certainty: 'verified',
      preferred: null,
      machines: [
        { environmentId: 'env-local', label: 'Tento počítač', status: 'online' },
        { environmentId: 'env-mac', label: 'Mac', status: 'offline' },
      ],
    });
    expect(catalog).toMatchObject({
      projects: [{ projectId: 'project-1' }],
      agents: [{ instanceId: 'agent-1', model: 'model-1' }],
      actions: ['check', 'propose'],
      failure: null,
    });
  });

  it('says that the machine list is incomplete and completes it on request', async () => {
    t3.linkMachine({ environmentId: 'env-mac', label: 'Mac' });
    t3.failNext('t3_environment_links', {
      type: 'tool-error',
      code: 'orchestration_error',
      message: 'Links are not available',
    });
    const { draftId } = await harness.open();

    const options = await harness.call('local.launcher.options', { draftId });
    const refreshed = await harness.call('local.launcher.refreshMachines');

    expect(options).toMatchObject({
      status: 'ready',
      certainty: 'incomplete',
      machines: [{ environmentId: 'env-local' }],
    });
    expect(refreshed).toMatchObject({
      status: 'ready',
      certainty: 'verified',
      machines: [{ environmentId: 'env-local' }, { environmentId: 'env-mac' }],
    });
  });

  it('asks for a sign-in when there is none or T3 Code revoked it', async () => {
    const { draftId } = await harness.open();
    t3.revokeTokens();
    const revoked = await harness.call('local.launcher.options', { draftId });
    await harness.call('local.launcher.signOut');
    const missing = await harness.call('local.launcher.catalog', { environmentId: 'env-local' });
    const machines = await harness.call('local.launcher.refreshMachines');

    expect(machines).toMatchObject({ status: 'failed', reason: 'sign-in-required' });
    expect(revoked).toMatchObject({ status: 'failed', reason: 'sign-in-required' });
    expect(missing).toMatchObject({ projects: null, failure: { reason: 'sign-in-required' } });
  });
});

describe('launcher launch', () => {
  it('starts one supervised thread from a Slack thread and shows exactly what is sent', async () => {
    const draft = await harness.open(
      slackSource([
        slackMessage(2, { text: 'Aj mne.', authorName: 'Ján' }),
        slackMessage(1, { text: 'Export padá.' }),
        slackMessage(3, { text: 'Eva sa pridala', isSystem: true }),
      ]),
    );

    const result = await harness.launch(draft);
    const [thread] = t3.threads;

    expect(draft).toMatchObject({ place: '#vyvoj (Acme)', rememberFor: '#vyvoj' });
    expect(draft.messages.map(({ author, text }) => [author, text])).toEqual([
      ['Eva', 'Export padá.'],
      ['Ján', 'Aj mne.'],
    ]);
    expect(t3.threads).toHaveLength(1);
    expect(thread).toMatchObject({
      runtimeMode: 'approval-required',
      interactionMode: 'default',
      workspaceStrategy: { type: 'root' },
    });
    expect(thread?.message).toContain('Export padá.');
    expect(thread?.message).toContain('https://acme.slack.test/archives/C0GENERAL/p1');
    expect(thread?.message).not.toContain('Eva sa pridala');
    expect(result).toMatchObject({
      outcome: { status: 'started', threadId: thread?.threadId },
      choiceSaved: true,
    });
  });

  it('turns a mail conversation into text, also from HTML and from a partial body', async () => {
    const draft = await harness.open(
      mailSource([
        mailMessage({
          textBody: null,
          htmlBody: '<p>Pozri <a href="https://klient.test/chyba">chybu</a></p>',
        }),
        mailMessage({
          id: 'msg_2' as never,
          date: '2026-12-29T09:00:00.000Z',
          textBody: null,
          complete: false,
          from: null,
        }),
      ]),
    );

    expect(draft).toMatchObject({ place: 'Problém s faktúrou', rememberFor: 'Eva@Klient.test' });
    expect(draft.messages).toMatchObject([
      { author: 'Eva <Eva@Klient.test>', text: 'Pozri chybu [https://klient.test/chyba]' },
      { author: 'Neznámy odosielateľ', text: 'Ukážka\n[načítaná je iba ukážka správy]' },
    ]);
  });

  it('keeps the opening message of a long thread and tells the agent what is missing', async () => {
    const draft = await harness.open(
      slackSource(Array.from({ length: 50 }, (_item, index) => slackMessage(index))),
    );
    await harness.launch(draft);

    expect(draft.omittedMessages).toBe(10);
    expect(draft.messages.map(({ text }) => text).slice(0, 2)).toEqual(['Správa 0', 'Správa 11']);
    expect(t3.threads[0]?.message).toContain('vynechaných správ: 10');
  });

  it('is idempotent for a double submit and for a repeated one', async () => {
    const draft = await harness.open();

    const [first, second] = await Promise.all([harness.launch(draft), harness.launch(draft)]);
    const third = await harness.launch(draft, choiceOf({ action: 'propose' }));

    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
    expect(second.outcome).toEqual(first.outcome);
    expect(third.outcome).toEqual(first.outcome);
  });

  it('allows another choice after a clear refusal', async () => {
    const draft = await harness.open();

    const refused = await harness.launch(draft, choiceOf({ projectId: 'zmazany' }));
    const started = await harness.launch(draft);

    expect(refused.outcome).toMatchObject({ status: 'failed', reason: 'project-missing' });
    expect(started.outcome.status).toBe('started');
  });

  it('refuses an action above the granted access and an offline machine', async () => {
    t3.linkMachine({ environmentId: 'env-mac', status: 'unreachable' });
    const draft = await harness.open();

    const fix = await harness.launch(draft, choiceOf({ action: 'fix' }));
    const offline = await harness.launch(draft, choiceOf({ environmentId: 'env-mac' }));

    expect(fix.outcome).toMatchObject({ reason: 'access-denied' });
    expect(offline.outcome).toMatchObject({ reason: 'machine-offline' });
    expect(t3.threads).toHaveLength(0);
  });

  it('reports an unknown draft as not found', async () => {
    const result = await harness.request('local.launcher.launch', {
      draftId: 'nikdy',
      choice: choiceOf(),
      remember: false,
      repeat: false,
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'not_found' } });
  });
});

describe('launcher preferences', () => {
  it('offers the choice of the channel, then the last used one, also after a restart', async () => {
    t3.state.local.projects.push(fakeProject({ id: 'project-2' }));
    const remembered = choiceOf({ projectId: 'project-2' });
    await harness.launch(await harness.open(), remembered, { remember: true });
    await harness.launch(await harness.open(mailSource()), choiceOf({ action: 'propose' }));
    harness.restart();

    expect(await preferredFor()).toEqual(remembered);
    expect(await preferredFor(mailSource())).toEqual(choiceOf({ action: 'propose' }));
  });

  it('remembers a mail sender regardless of letter case', async () => {
    await harness.launch(await harness.open(mailSource()), choiceOf(), { remember: true });
    await harness.launch(await harness.open(), choiceOf({ action: 'propose' }));

    expect(await preferredFor(mailSource([mailMessage()], 'eva@klient.test'))).toEqual(choiceOf());
    expect(await preferredFor(mailSource([mailMessage()], 'jan@klient.test'))).toEqual(
      choiceOf({ action: 'propose' }),
    );
  });

  it('stores no message text on disk', async () => {
    await harness.launch(await harness.open(), choiceOf(), { remember: true });

    const stored = await Promise.all(
      ['launcher-records.json', 'launcher-preferences.json'].map((name) =>
        readFile(dir.file(name), 'utf8'),
      ),
    );

    expect(stored[0]).toContain('"status": "started"');
    expect(stored.join('')).not.toContain('Export padá');
  });
});

describe('launcher attachments', () => {
  const image = {
    id: 'F0IMAGE',
    name: 'chyba.png',
    mimeType: 'image/png',
    sizeBytes: PNG_IMAGE.length,
    isImage: true,
    externalUrl: null,
  };
  const message = slackMessage(1, { files: [image] });

  it('hands images over and names them in the preview', async () => {
    harness.slackFiles.set(`${message.id}/F0IMAGE`, PNG_IMAGE);
    const draft = await harness.open(slackSource([message]));
    await harness.launch(draft);

    expect(draft.messages[0]?.attachments).toEqual(['chyba.png']);
    expect(t3.threads[0]?.attachments).toMatchObject([
      { name: 'chyba.png', sizeBytes: PNG_IMAGE.length },
    ]);
  });

  it('starts anyway and tells the agent when an image cannot be read', async () => {
    const result = await harness.launch(await harness.open(slackSource([message])));

    expect(result.outcome.status).toBe('started');
    expect(t3.threads[0]?.attachments).toEqual([]);
    expect(t3.threads[0]?.message).toContain('súbor sa nepodarilo preniesť');
  });
});
