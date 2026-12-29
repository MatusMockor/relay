import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createSourceFingerprint,
  HttpsFileFetcher,
  ImageAttacher,
  LaunchService,
  T3McpClient,
  T3SessionService,
} from '../src';
import {
  FakeT3Server,
  FixedClock,
  launchRequest,
  MemoryLaunchRecordRepository,
  MemoryT3SessionStore,
  sourceMessage,
} from './support';

const LAUNCH = 't3_thread_launch';
const LOOKUPS_PER_CHECK = 4;

let t3: FakeT3Server;
let clock: FixedClock;
let store: MemoryT3SessionStore;
let records: MemoryLaunchRecordRepository;

const restartedService = (): LaunchService => {
  const sessions = new T3SessionService({ mcpUrl: t3.mcpUrl, store, clock });
  const client = new T3McpClient({ mcpUrl: t3.mcpUrl, tokens: sessions, launchTimeoutMs: 1000 });
  return new LaunchService({
    client,
    sessions,
    records,
    clock,
    images: new ImageAttacher(client, new HttpsFileFetcher({ allowedHosts: {} })),
    delay: () => Promise.resolve(),
  });
};

const signIn = (): Promise<void> =>
  store.save({
    accessToken: t3.issueToken('auto-accept-edits'),
    expiresAt: '2027-01-28T10:00:00.000Z',
    environmentId: 'env-local',
    resource: t3.mcpUrl,
    grantedMode: 'auto-accept-edits',
  });

const loseLaunch = async (hiddenChecks: number): Promise<void> => {
  const hiddenLookups = LOOKUPS_PER_CHECK * hiddenChecks;
  t3.failNext(LAUNCH, { type: 'drop-after-run', hiddenLookups });
  expect(await restartedService().launch(launchRequest())).toMatchObject({ reason: 'uncertain' });
  clock.advance(1000);
};

beforeEach(async () => {
  t3 = await FakeT3Server.start();
  clock = new FixedClock('2026-12-29T10:00:00.000Z');
  store = new MemoryT3SessionStore();
  records = new MemoryLaunchRecordRepository();
  await signIn();
});

afterEach(async () => {
  await t3.stop();
});

describe('LaunchService with an earlier launch of the same source', () => {
  it('knows nothing about a new or a settled source', async () => {
    expect(await restartedService().reconcile(launchRequest())).toBeNull();
    await restartedService().launch(launchRequest());
    expect(await restartedService().reconcile(launchRequest())).toBeNull();
  });

  it('finds the thread after a restart and settles the record', async () => {
    await loseLaunch(1);

    const outcome = await restartedService().reconcile(launchRequest());

    const threadId = t3.threads[0]?.threadId;
    expect(outcome).toMatchObject({ status: 'started', threadId, isEarlier: true });
    expect((await records.find('key-1'))?.outcome).toMatchObject({ status: 'started', threadId });
    expect(await restartedService().reconcile(launchRequest())).toBeNull();
  });

  it('refuses a new key for the source until the owner repeats it on purpose', async () => {
    await loseLaunch(2);
    const next = launchRequest({ requestKey: 'key-2' });

    expect(await restartedService().launch(next)).toMatchObject({ reason: 'uncertain' });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
    expect(await records.find('key-2')).toBeNull();

    expect(await restartedService().launch({ ...next, repeat: true })).toMatchObject({
      status: 'started',
    });
    expect(t3.threads).toHaveLength(2);
    expect(await restartedService().reconcile(launchRequest())).toBeNull();
  });

  it('answers a new key with the thread it finds', async () => {
    await loseLaunch(1);

    const outcome = await restartedService().launch(launchRequest({ requestKey: 'key-2' }));

    expect(outcome).toMatchObject({ threadId: t3.threads[0]?.threadId, isEarlier: true });
    expect(t3.callsTo(LAUNCH)).toHaveLength(1);
  });

  it('asks for a sign-in instead of guessing', async () => {
    await loseLaunch(1);
    await store.clear();

    expect(await restartedService().reconcile(launchRequest())).toMatchObject({
      reason: 'sign-in-required',
    });
  });

  it('does not hold back another source', async () => {
    await loseLaunch(2);
    const other = launchRequest({ requestKey: 'key-2', messages: [sourceMessage({ id: 'm-2' })] });

    expect(await restartedService().launch(other)).toMatchObject({ status: 'started' });
  });
});

describe('createSourceFingerprint', () => {
  const { container } = launchRequest();
  const source = { container, messages: [{ id: '2' }, { id: '1' }] };

  it('depends only on the kind, the container and the set of messages', () => {
    const fingerprint = createSourceFingerprint(source);

    expect(fingerprint).toMatch(/^[0-9a-f]{64}$/);
    const renamed = {
      container: { ...container, name: 'nove' },
      messages: [{ id: '1' }, { id: '2' }],
    };
    expect(createSourceFingerprint(renamed)).toBe(fingerprint);
    for (const change of [{ kind: 'mail' as const }, { containerId: 'iny' }]) {
      const changed = { ...source, container: { ...container, ...change } };
      expect(createSourceFingerprint(changed)).not.toBe(fingerprint);
    }
    expect(createSourceFingerprint({ ...source, messages: [{ id: '1' }] })).not.toBe(fingerprint);
  });
});
