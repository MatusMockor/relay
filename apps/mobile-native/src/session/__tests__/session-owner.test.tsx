import { deliverMail, type GreenMailAccount } from '@relay/local-runtime/testing';
import { render, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { createGreenMailMailbox } from '../../../test/support/greenmail-mailbox';
import { receivedMails } from '../../../test/support/greenmail-received';
import { findRowFor } from '../../../test/support/inbox-driver';
import { newEntry } from '../../../test/support/journal-entries';
import { expectNeverHappens } from '../../../test/support/never-happens';
import { resumeApp } from '../../../test/support/recovery-driver';
import { testQueryClient } from '../../../test/support/render-app';
import { accountBody, type Cleanups, SYNC_TIMEOUT } from '../../../test/support/send-world';
import { type SessionWorld, startSessionWorld } from '../../../test/support/session-world';
import { App } from '../../app/App';
import { VersionedJournalFiles } from '../../features/compose/journal-files';
import { SendJournal } from '../../features/compose/send-journal';
import { BootGate } from '../BootGate';
import type { MobileSession } from '../mobile-session';

jest.setTimeout(90_000);

const CORE_WAITS_FOR_RESUME = 'Background work waits for the app to resume';

describe('session owner', () => {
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

  const bootForBackground = async (world: SessionWorld): Promise<MobileSession> => {
    const session = world.owner.acquire('background');
    await session.connection.ready;
    return session;
  };

  const becomeActive = async (): Promise<void> => {
    Reflect.set(AppState, 'currentState', 'active');
    await resumeApp();
  };

  it('boots one core for a background acquire without a mounted root', async () => {
    const world = startSessionWorld(cleanups);

    const session = await bootForBackground(world);

    expect(world.owner.acquire('background')).toBe(session);
    expect(world.boots()).toBe(1);
    expect(await session.client.listAccounts()).toEqual([]);
    await waitFor(() => {
      expect(world.logs).toContainEqual(expect.stringContaining(CORE_WAITS_FOR_RESUME));
    });
    expect(world.powerPosts()).toEqual([]);
  });

  it('reuses the core when the foreground attaches', async () => {
    const sender = await mailbox();
    await deliverMail(sender, { from: sender.email, subject: 'Ranná pošta', text: 'Ahoj' });
    const world = startSessionWorld(cleanups);
    const session = await bootForBackground(world);
    const account = await session.client.createAccount(accountBody(sender));
    await session.client.syncNow(account.id);

    await render(
      <BootGate owner={world.owner}>
        {({ client, services }) => (
          <App client={client} services={services} queryClient={testQueryClient()} />
        )}
      </BootGate>,
    );
    await findRowFor('Ranná pošta', SYNC_TIMEOUT);

    expect(world.boots()).toBe(1);
    expect(world.powerPosts()).toEqual([]);

    await becomeActive();

    await waitFor(() => {
      expect(world.powerPosts()).toEqual(['resume']);
    });
    expect(world.boots()).toBe(1);
  });

  it('does not recover sends while booted for the background', async () => {
    const sender = await mailbox();
    const recipient = await mailbox();
    const world = startSessionWorld(cleanups);
    const session = await bootForBackground(world);
    const account = await session.client.createAccount(accountBody(sender));
    const earlier = new SendJournal(
      new VersionedJournalFiles(world.folder),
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

    await expectNeverHappens(() => world.powerPosts().length > 0 || world.time.events.length > 0);

    const { entries } = await session.services.sends.journal.list();
    expect(entries.map(({ id, state }) => ({ id, state }))).toEqual([
      { id: 'seed-pending', state: 'pending' },
    ]);
    expect(await receivedMails(recipient)).toEqual([]);

    await becomeActive();

    await waitFor(() => {
      expect(world.powerPosts()).toEqual(['resume']);
    });
  });
});
