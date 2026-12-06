import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalMailClient } from '@relay/client/local';
import { MemorySecretStore } from '@relay/local-runtime/testing';
import {
  createGreenMailAccount,
  deliverMail,
  type GreenMailAccount,
} from '@relay/local-runtime/testing';
import { testInfra } from '@relay/config/test-infra';
import { GREENMAIL_CERT_PEM, routeNodeSocketsToShims } from '@relay/react-native-node/testing';
import type { RealtimeEvent } from '@relay/shared/realtime';
import { openDatabase } from '@relay/store-sqlite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { type CoreHostHarness, startCoreHostHarness } from './support/core-host-harness';
import { secureAccountBody } from './support/greenmail-account';
import { createTestPlatform, type TestPlatform } from './support/platform-services';

const { greenmail } = testInfra;

describe('core host against GreenMail', () => {
  const cleanups: (() => Promise<void> | void)[] = [];
  let restoreSockets: () => void = () => undefined;

  beforeAll(() => {
    restoreSockets = routeNodeSocketsToShims();
  });

  afterAll(() => {
    restoreSockets();
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const mailbox = async (): Promise<GreenMailAccount> => {
    const account = await createGreenMailAccount();
    cleanups.push(() => account.remove());
    return account;
  };

  const start = (options: Parameters<typeof startCoreHostHarness>[0] = {}): CoreHostHarness => {
    const harness = startCoreHostHarness(options);
    cleanups.push(() => harness.close());
    return harness;
  };

  const temporaryDirectory = async (): Promise<string> => {
    const directory = await mkdtemp(join(tmpdir(), 'relay-core-host-'));
    cleanups.push(() => rm(directory, { recursive: true, force: true }));
    return directory;
  };

  it('adds an IMAP account and lists synced threads through the bridge', async () => {
    const account = await mailbox();
    const harness = start();
    const client = createLocalMailClient(harness.connection.bridge);
    const events: RealtimeEvent[] = [];
    client.subscribe((event) => events.push(event));
    await harness.connection.ready;
    const body = secureAccountBody(account);

    const check = await client.testConnection({ settings: body.settings, password: body.password });
    const created = await client.createAccount(body);
    await deliverMail(account, { from: account.email, subject: 'Prvá správa', text: 'Ahoj' });
    await deliverMail(account, { from: account.email, subject: 'Druhá správa', text: 'Ahoj' });
    await client.syncNow(created.id);

    expect(check).toEqual({ imap: { ok: true, error: null }, smtp: { ok: true, error: null } });
    await vi.waitFor(
      async () => {
        const { items } = await client.listThreads({ view: 'inbox' });
        expect(items.map((thread) => thread.subject).sort()).toEqual([
          'Druhá správa',
          'Prvá správa',
        ]);
      },
      { timeout: 15_000, interval: 200 },
    );
    expect(events.some((event) => event.type === 'account.upserted')).toBe(true);
    const secured = harness.socketFactory.connects.flatMap(({ port, tls }) =>
      tls === undefined ? [] : [{ port, pin: tls.pinnedCertificatePem }],
    );
    expect(new Set(secured.map(({ port }) => port))).toEqual(
      new Set([greenmail.imapsPort, greenmail.smtpsPort]),
    );
    expect(secured.every(({ pin }) => pin === GREENMAIL_CERT_PEM)).toBe(true);
  });

  it('adds a manual task to a synced thread through the bridge', async () => {
    const account = await mailbox();
    const harness = start();
    const client = createLocalMailClient(harness.connection.bridge);
    const created = await client.createAccount(secureAccountBody(account));
    await deliverMail(account, { from: account.email, subject: 'Ponuka na web', text: 'Ahoj' });
    await client.syncNow(created.id);
    const threadId = await vi.waitFor(
      async () => {
        const [thread] = (await client.listThreads({ view: 'inbox' })).items;
        expect(thread).toBeDefined();
        return thread?.id;
      },
      { timeout: 15_000, interval: 200 },
    );
    expect(threadId).toBeDefined();
    if (threadId === undefined) {
      return;
    }

    const task = await client.createTask({ threadId, priority: 'high' });

    expect(task).toMatchObject({ threadId, title: 'Ponuka na web', source: 'manual' });
    const { items } = await client.listTasks({ threadId });
    expect(items.map((listed) => listed.id)).toEqual([task.id]);
  });

  it('stores the password through the platform Keychain port', async () => {
    const account = await mailbox();
    const secrets = new MemorySecretStore();
    const harness = start({ platform: createTestPlatform(secrets) });
    const client = createLocalMailClient(harness.connection.bridge);

    await client.createAccount(secureAccountBody(account));

    expect(secrets.keys()).toEqual([expect.stringMatching(/^credentials\//)]);
  });

  it('persists across a restart', async () => {
    const account = await mailbox();
    const directory = await temporaryDirectory();
    const platform: TestPlatform = createTestPlatform();
    const openFile = () =>
      openDatabase(join(directory, 'relay.sqlite'), { transactionScope: 'explicit' });
    const first = start({ platform, openDatabase: openFile });
    await createLocalMailClient(first.connection.bridge).createAccount(secureAccountBody(account));
    await first.close();

    const second = start({ platform, openDatabase: openFile });
    const accounts = await createLocalMailClient(second.connection.bridge).listAccounts();

    expect(accounts.map((listed) => listed.email)).toEqual([account.email]);
  });

  it('forwards queue stalls to the log', async () => {
    const harness = start();
    await harness.connection.ready;
    const [reportStall] = harness.stallReporters;

    reportStall?.({ heldMs: 12_000, waiting: 2, waiterKind: 'operation', waiterStack: 'at run' });

    await vi.waitFor(() => {
      expect(harness.logs.filter((line) => line.includes('waiterKind'))).toEqual([
        expect.stringMatching(/^warn: .*"heldMs":12000.*"waiterKind":"operation"/),
      ]);
    });
  });
});
