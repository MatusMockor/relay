import { deliverMail, type GreenMailAccount } from '@relay/local-runtime/testing';
import type { MailAccount } from '@relay/shared';
import { render } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { createGreenMailMailbox } from '../../../test/support/greenmail-mailbox';
import { rotateGreenMailPassword } from '../../../test/support/greenmail-password';
import { receivedMails } from '../../../test/support/greenmail-received';
import { findRowFor } from '../../../test/support/inbox-driver';
import { newEntry } from '../../../test/support/journal-entries';
import { expectNeverHappens } from '../../../test/support/never-happens';
import { testQueryClient } from '../../../test/support/render-app';
import { accountBody, type Cleanups, SYNC_TIMEOUT } from '../../../test/support/send-world';
import {
  type SessionWorld,
  type SessionWorldOptions,
  startSessionWorld,
} from '../../../test/support/session-world';
import { stallingSockets } from '../../../test/support/stalling-sockets';
import { App } from '../../app/App';
import { VersionedJournalFiles } from '../../features/compose/journal-files';
import { SendJournal } from '../../features/compose/send-journal';
import { BootGate } from '../../session/BootGate';
import type { MobileSession } from '../../session/mobile-session';
import { BACKGROUND_REFRESH_BUDGET_MS } from '../refresh-timing';
import { runBackgroundRefresh } from '../run-background-refresh';

jest.setTimeout(90_000);

const SYNC_CALL = 'local.sync.now';
const FINISHED = 'relay-background-refresh finished:';

interface Refresh {
  readonly world: SessionWorld;
  readonly logs: string[];
  readonly run: (options?: {
    readonly budgetMs?: number;
    readonly expired?: AbortSignal;
  }) => Promise<'success' | 'failed'>;
}

describe('background refresh against GreenMail', () => {
  const original: unknown = Reflect.get(AppState, 'currentState');
  const cleanups: Cleanups = [];

  beforeEach(() => {
    Reflect.set(AppState, 'currentState', 'background');
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
    Reflect.set(AppState, 'currentState', original);
  });

  const mailbox = async (): Promise<GreenMailAccount> => {
    const created = await createGreenMailMailbox();
    cleanups.push(() => created.remove());
    return created;
  };

  const refreshIn = (options: SessionWorldOptions = {}): Refresh => {
    const world = startSessionWorld(cleanups, options);
    const logs: string[] = [];
    return {
      world,
      logs,
      run: ({
        budgetMs = BACKGROUND_REFRESH_BUDGET_MS,
        expired = new AbortController().signal,
      } = {}) =>
        runBackgroundRefresh({
          acquire: () => world.owner.acquire('background'),
          expired,
          budgetMs,
          log: (line) => logs.push(line),
        }),
    };
  };

  const bootedWithAccount = async (
    refresh: Refresh,
    sender: GreenMailAccount,
  ): Promise<{ readonly session: MobileSession; readonly account: MailAccount }> => {
    const session = refresh.world.owner.acquire('background');
    await session.connection.ready;
    const account = await session.client.createAccount(accountBody(sender));
    await session.client.syncNow(account.id);
    return { session, account };
  };

  const subjectsOf = async (session: MobileSession): Promise<string[]> => {
    const { items } = await session.client.listThreads({ view: 'inbox' });
    return items.map((thread) => thread.subject);
  };

  const elapsedOf = async <Value,>(work: Promise<Value>): Promise<[Value, number]> => {
    const started = Date.now();
    const value = await work;
    return [value, Date.now() - started];
  };

  it('syncs new mail in a background refresh', async () => {
    const sender = await mailbox();
    const refresh = refreshIn();
    const { session } = await bootedWithAccount(refresh, sender);
    await deliverMail(sender, { from: sender.email, subject: 'Nová pošta', text: 'Ahoj' });

    expect(await refresh.run()).toBe('success');

    expect(await subjectsOf(session)).toContain('Nová pošta');
    expect(refresh.logs).toEqual([`${FINISHED} success`]);
    expect(refresh.world.boots()).toBe(1);
    expect(refresh.world.powerPosts()).toEqual([]);
  });

  it('does nothing without accounts', async () => {
    const refresh = refreshIn();

    expect(await refresh.run()).toBe('success');

    expect(refresh.world.tap.calls(SYNC_CALL)).toEqual([]);
    expect(refresh.logs).toEqual([`${FINISHED} success`]);
  });

  it('fails within the budget when the core never becomes ready', async () => {
    const refresh = refreshIn({ boot: 'never' });

    const [outcome, elapsed] = await elapsedOf(refresh.run({ budgetMs: 200 }));

    expect(outcome).toBe('failed');
    expect(elapsed).toBeLessThan(400);
    expect(refresh.logs).toEqual([`${FINISHED} failed (timeout)`]);
  });

  it('fails within the budget when the account list hangs', async () => {
    const refresh = refreshIn();
    await refresh.world.owner.acquire('background').connection.ready;
    const held = refresh.world.tap.holdRequest('local.accounts.list');

    const [outcome, elapsed] = await elapsedOf(refresh.run({ budgetMs: 300 }));
    await held.reached;
    held.release();

    expect(outcome).toBe('failed');
    expect(elapsed).toBeLessThan(600);
    expect(refresh.logs).toEqual([`${FINISHED} failed (timeout)`]);
    expect(refresh.world.tap.calls(SYNC_CALL)).toEqual([]);
  });

  it('fails within the budget when the sync hangs', async () => {
    const sender = await mailbox();
    const sockets = stallingSockets(cleanups);
    const refresh = refreshIn({ sockets });
    await bootedWithAccount(refresh, sender);
    await sockets.stall();
    const syncsBefore = refresh.world.tap.calls(SYNC_CALL).length;

    const [outcome, elapsed] = await elapsedOf(refresh.run({ budgetMs: 1_000 }));

    expect(outcome).toBe('failed');
    expect(elapsed).toBeLessThan(2_000);
    expect(refresh.world.tap.calls(SYNC_CALL).slice(syncsBefore)).toEqual([{}]);
    expect(refresh.logs).toEqual([`${FINISHED} failed (timeout)`]);
  });

  it('stops at native expiration', async () => {
    const sender = await mailbox();
    const refresh = refreshIn();
    await bootedWithAccount(refresh, sender);
    const held = refresh.world.tap.holdRequest(SYNC_CALL);
    const expiry = new AbortController();

    const running = refresh.run({ expired: expiry.signal });
    await held.reached;
    const expiredAt = Date.now();
    expiry.abort();
    const outcome = await running;
    const elapsed = Date.now() - expiredAt;
    held.release();

    expect(outcome).toBe('failed');
    expect(elapsed).toBeLessThan(100);
    expect(refresh.logs).toEqual([`${FINISHED} failed (expired)`]);
    await expectNeverHappens(() => refresh.world.powerPosts().length > 0);
  });

  it('reports a failed sync without throwing', async () => {
    const sender = await mailbox();
    const refresh = refreshIn();
    await bootedWithAccount(refresh, sender);
    const rotated = await rotateGreenMailPassword(sender, 'pw-rotated-in-background');
    cleanups.push(() => rotated.remove());

    expect(await refresh.run()).toBe('failed');

    expect(refresh.logs).toHaveLength(1);
    expect(refresh.logs[0]).toMatch(/^relay-background-refresh finished: failed \(sync \S+: .+\)$/);
    expect(refresh.logs[0]).not.toContain(sender.password);
    expect(refresh.logs[0]).not.toContain(rotated.password);
  });

  it('never sends from a background refresh', async () => {
    const sender = await mailbox();
    const recipient = await mailbox();
    const refresh = refreshIn();
    const { session, account } = await bootedWithAccount(refresh, sender);
    const earlier = new SendJournal(
      new VersionedJournalFiles(refresh.world.folder),
      'earlier-process',
      () => new Date(),
    );
    await earlier.write(
      newEntry('seed-pending', {
        draft: {
          accountId: account.id,
          to: [{ name: null, email: recipient.email }],
          cc: [],
          bcc: [],
          subject: 'Čaká na odoslanie',
          body: 'Ahoj',
          inReplyToThreadId: null,
          inReplyToMessageId: null,
          attachments: [],
        },
        subject: 'Čaká na odoslanie',
      }),
    );

    expect(await refresh.run()).toBe('success');

    await expectNeverHappens(
      () => refresh.world.powerPosts().length > 0 || refresh.world.time.events.length > 0,
    );
    const { entries } = await session.services.sends.journal.list();
    expect(entries.map(({ id, state }) => ({ id, state }))).toEqual([
      { id: 'seed-pending', state: 'pending' },
    ]);
    expect(await receivedMails(recipient)).toEqual([]);
  });

  it('shares the core with a foreground attach during the run', async () => {
    const sender = await mailbox();
    const refresh = refreshIn();
    await bootedWithAccount(refresh, sender);
    await deliverMail(sender, { from: sender.email, subject: 'Počas behu', text: 'Ahoj' });
    const held = refresh.world.tap.holdRequest(SYNC_CALL);

    const running = refresh.run();
    await held.reached;
    await render(
      <BootGate owner={refresh.world.owner}>
        {({ client, services }) => (
          <App client={client} services={services} queryClient={testQueryClient()} />
        )}
      </BootGate>,
    );
    held.release();

    expect(await running).toBe('success');
    await findRowFor('Počas behu', SYNC_TIMEOUT);
    expect(refresh.world.boots()).toBe(1);
    const session = refresh.world.owner.acquire('foreground');
    expect((await subjectsOf(session)).filter((subject) => subject === 'Počas behu')).toHaveLength(
      1,
    );
  });
});
