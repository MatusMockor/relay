import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createRequestKey,
  HttpsFileFetcher,
  ImageAttacher,
  type LaunchChoice,
  type LaunchRequest,
  LaunchService,
  type T3Session,
  T3McpClient,
  T3SessionService,
  threadUrl,
} from '../src';
import {
  type FakeAccess,
  FakeFileHost,
  fakeProvider,
  FakeT3Server,
  FixedClock,
  launchRequest,
  MemoryLaunchRecordRepository,
  MemoryT3SessionStore,
  PNG_IMAGE,
  sourceAttachment,
  sourceMessage,
} from './support';

const LAUNCH = 't3_thread_launch';

let t3: FakeT3Server;
let clock: FixedClock;
let store: MemoryT3SessionStore;
let records: MemoryLaunchRecordRepository;
let waited: number[];
let service: LaunchService;

const signedIn = (access: FakeAccess): T3Session => ({
  accessToken: t3.issueToken(access),
  expiresAt: '2027-01-28T10:00:00.000Z',
  environmentId: 'env-local',
  resource: t3.mcpUrl,
  grantedMode: access,
});

const buildService = (files = new HttpsFileFetcher({ allowedHosts: {} })): LaunchService => {
  const sessions = new T3SessionService({ mcpUrl: t3.mcpUrl, store, clock });
  const client = new T3McpClient({ mcpUrl: t3.mcpUrl, tokens: sessions, launchTimeoutMs: 1000 });
  return new LaunchService({
    client,
    sessions,
    records,
    clock,
    images: new ImageAttacher(client, files),
    delay: (milliseconds) => {
      waited.push(milliseconds);
      return Promise.resolve();
    },
  });
};

const requestWith = (choice: Partial<LaunchChoice>): LaunchRequest => {
  const request = launchRequest();
  return { ...request, choice: { ...request.choice, ...choice } };
};

const onMac: Partial<LaunchChoice> = {
  environmentId: 'env-mac',
  projectId: 'linked-project-1',
};

beforeEach(async () => {
  t3 = await FakeT3Server.start();
  clock = new FixedClock('2026-12-29T10:00:00.000Z');
  store = new MemoryT3SessionStore(signedIn('auto-accept-edits'));
  records = new MemoryLaunchRecordRepository();
  waited = [];
  service = buildService();
});

afterEach(async () => {
  await t3.stop();
});

describe('LaunchService', () => {
  it.each([
    ['check', 'approval-required', 'root'],
    ['propose', 'approval-required', 'root'],
    ['fix', 'auto-accept-edits', 'worktree'],
  ] as const)('starts %s with every mode stated', async (action, runtimeMode, workspace) => {
    const outcome = await service.launch(requestWith({ action }));

    const threadId = t3.threads[0]?.threadId ?? '';
    expect(outcome).toEqual({
      status: 'started',
      environmentId: 'env-local',
      threadId,
      url: threadUrl('env-local', threadId),
    });
    expect(t3.callsTo(LAUNCH)[0]).toMatchObject({
      projectId: 'project-1',
      modelSelection: { instanceId: 'agent-1', model: 'model-1' },
      runtimeMode,
      interactionMode: 'default',
      workspaceStrategy: { type: workspace },
      clientRequestId: 'key-1',
    });
    expect((await records.find('key-1'))?.outcome).toEqual(outcome);
  });

  it('starts one thread for a double click, a repeat and a restart of the service', async () => {
    const [first, second] = await Promise.all([
      service.launch(launchRequest()),
      service.launch(launchRequest()),
    ]);
    const repeated = await service.launch(launchRequest());
    const afterRestart = await buildService().launch(launchRequest());

    expect([second, repeated, afterRestart]).toEqual([first, first, first]);
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('keeps the first thread even after a new sign-in', async () => {
    const first = await service.launch(launchRequest());
    await store.save(signedIn('auto-accept-edits'));

    expect(await service.launch(launchRequest())).toEqual(first);
    expect(t3.threads).toHaveLength(1);
  });

  it('finds the thread of a lost reply, also when it shows up late', async () => {
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 2 });

    const outcome = await service.launch(launchRequest());

    expect(outcome).toMatchObject({ status: 'started', threadId: t3.threads[0]?.threadId });
    expect(waited).toEqual([0, 1000, 2000]);
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it.each([202, 502])('looks for the thread after HTTP %i without a result', async (status) => {
    t3.failNext(LAUNCH, { type: 'http-status', status, run: true });

    expect(await service.launch(launchRequest())).toMatchObject({ status: 'started' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('refuses a model that is gone and lets T3 judge one outside a short list', async () => {
    const goneModel = requestWith({ model: 'gone' });
    expect(await service.launch(goneModel)).toMatchObject({ reason: 'agent-unavailable' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);

    t3.state.local.providers = [fakeProvider({ omittedModels: 3 })];
    await service.launch(goneModel);
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('never launches again while the result is uncertain', async () => {
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 8 });

    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'uncertain' });
    expect(await buildService().launch(launchRequest())).toMatchObject({ reason: 'uncertain' });
    expect(await service.launch(launchRequest())).toMatchObject({ status: 'started' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
    expect(t3.threads).toHaveLength(1);
  });

  it('stays uncertain when the sign-in ended before the answer was known', async () => {
    t3.failNext(LAUNCH, { type: 'drop-before-run' });
    await service.launch(launchRequest());
    await store.clear();
    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'sign-in-required' });

    await store.save(signedIn('auto-accept-edits'));
    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'uncertain' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('does not relaunch after a crash between sending and saving', async () => {
    await records.save({
      requestKey: 'key-1',
      sourceFingerprint: 'source-1',
      container: launchRequest().container,
      choice: launchRequest().choice,
      outcome: { status: 'failed', reason: 'uncertain', detail: '' },
      createdAt: '2026-12-29T09:59:00.000Z',
    });

    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'uncertain' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);
  });

  it('may try again after a clear refusal', async () => {
    t3.failNext(LAUNCH, { type: 'tool-error', code: 'provider_unavailable', message: 'Busy' });
    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'agent-unavailable' });

    expect(await service.launch(launchRequest())).toMatchObject({ status: 'started' });
  });

  it.each([
    ['approval-required', 'fix'],
    ['read-only', 'check'],
  ] as const)('with %s access refuses %s instead of raising it', async (access, action) => {
    await store.save(signedIn(access));

    const outcome = await service.launch(requestWith({ action }));

    expect(outcome).toMatchObject({ reason: 'access-denied' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);
  });

  it('refuses an agent that cannot run in the mode of the action', async () => {
    t3.state.local.providers = [fakeProvider({ runtimeModes: ['full-access'] })];

    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'agent-unavailable' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);
  });

  it('names a missing project, a missing sign-in and a stopped T3 Code', async () => {
    const missing = requestWith({ projectId: 'gone' });
    expect(await service.launch(missing)).toMatchObject({ reason: 'project-missing' });

    t3.revokeTokens();
    expect(await service.launch(launchRequest())).toMatchObject({ reason: 'sign-in-required' });

    await t3.stop();
    expect(await buildService().launch(launchRequest())).toMatchObject({ reason: 'unavailable' });
  });

  it('hands the images of the source to a thread on this machine', async () => {
    const files = await FakeFileHost.start();
    const attachment = sourceAttachment({ url: files.serve('/a.png', PNG_IMAGE) });
    const allowed = { allowedHosts: { slack: [files.host] }, agent: files.agent };
    const message = sourceMessage({ attachments: [attachment] });

    const outcome = await buildService(new HttpsFileFetcher(allowed)).launch(
      launchRequest({ messages: [message] }),
    );
    await files.stop();

    const [sent] = t3.threads[0]?.attachments ?? [];
    expect(outcome.status).toBe('started');
    expect(sent).toMatchObject({ type: 'image', name: 'snimka.png', sizeBytes: PNG_IMAGE.length });
    expect(t3.state.uploads.get(sent?.id ?? '')?.bytes).toEqual(PNG_IMAGE);
    expect(t3.threads[0]?.message).not.toContain('nemáš k dispozícii');
  });

  it('starts on a linked machine and says the images stayed behind', async () => {
    t3.linkMachine({ environmentId: 'env-mac' });
    const message = sourceMessage({ attachments: [sourceAttachment()] });

    const outcome = await service.launch({ ...requestWith(onMac), messages: [message] });

    expect(outcome).toMatchObject({ status: 'started', environmentId: 'env-mac' });
    expect(t3.callsTo(LAUNCH)[0]).toMatchObject({ environmentId: 'env-mac' });
    expect(t3.callsTo(LAUNCH)[0]).not.toHaveProperty('attachments');
    expect(t3.threads[0]?.message).toContain('na tento počítač sa obrázky nedajú priložiť');
  });

  it('ignores the images of messages too old to be quoted', async () => {
    t3.linkMachine({ environmentId: 'env-mac' });
    const recent = Array.from({ length: 40 }, (_, index) => sourceMessage({ id: String(index) }));
    const messages = [sourceMessage({ attachments: [sourceAttachment()] }), ...recent];

    await service.launch({ ...requestWith(onMac), messages });

    expect(t3.threads[0]?.message).toContain('Starších správ vynechaných pre dĺžku: 1');
    expect(t3.threads[0]?.message).not.toContain('nemáš k dispozícii');
  });

  it.each([
    [{ status: 'unreachable' }, 'machine-offline'],
    [{ status: 'expired' }, 'machine-expired'],
    [{ access: 'read-only' }, 'access-denied'],
  ] as const)('refuses a linked machine with %j', async (state, reason) => {
    t3.linkMachine({ environmentId: 'env-mac', ...state });

    expect(await service.launch(requestWith(onMac))).toMatchObject({ reason });
    expect(t3.callsTo(LAUNCH)).toHaveLength(0);
  });

  it('refuses a machine that is no longer linked', async () => {
    expect(await service.launch(requestWith(onMac))).toMatchObject({ reason: 'unavailable' });
  });

  it('looks for a lost thread on the machine of the first attempt', async () => {
    t3.linkMachine({ environmentId: 'env-mac' });
    t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups: 4 });
    await service.launch(requestWith(onMac));

    const outcome = await service.launch(launchRequest());

    expect(outcome).toMatchObject({ status: 'started', environmentId: 'env-mac' });
    expect(t3.threads).toHaveLength(1);
  });
});

describe('createRequestKey', () => {
  const parts = { kind: 'slack', messageIds: ['2', '1'], action: 'check', draftId: 'd' } as const;

  it('ignores the message order and changes with everything else', () => {
    const key = createRequestKey(parts);

    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(createRequestKey({ ...parts, messageIds: ['1', '2'] })).toBe(key);
    expect(createRequestKey({ ...parts, action: 'fix' })).not.toBe(key);
    expect(createRequestKey({ ...parts, draftId: 'e' })).not.toBe(key);
  });
});

describe('threadUrl', () => {
  it('escapes ids the way T3 Code does', () => {
    expect(threadUrl('env-1', "mcp:launch:a.b!c'(d)*~")).toBe(
      'https://app.t3.codes/threads/env-1/mcp%3Alaunch%3Aa%2Eb%21c%27%28d%29%2A%7E',
    );
  });
});
