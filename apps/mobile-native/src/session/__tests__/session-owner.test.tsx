import { deliverMail, type GreenMailAccount } from '@relay/local-runtime/testing';
import { render, screen, waitFor } from '@testing-library/react-native';
import { AppState, Text } from 'react-native';
import { createGreenMailMailbox } from '../../../test/support/greenmail-mailbox';
import { findRowFor } from '../../../test/support/inbox-driver';
import { expectNeverHappens } from '../../../test/support/never-happens';
import { resumeApp } from '../../../test/support/recovery-driver';
import { testQueryClient } from '../../../test/support/render-app';
import { accountBody, type Cleanups, SYNC_TIMEOUT } from '../../../test/support/send-world';
import { type SessionWorld, startSessionWorld } from '../../../test/support/session-world';
import { App } from '../../app/App';
import { BootGate } from '../BootGate';
import type { MobileSession } from '../mobile-session';

jest.setTimeout(90_000);

const CORE_WAITS_FOR_RESUME = 'Background work waits for the app to resume';

describe('session owner', () => {
  const cleanups: Cleanups = [];

  beforeEach(() => {
    Reflect.set(AppState, 'currentState', 'background');
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const mailbox = async (): Promise<GreenMailAccount> => {
    const created = await createGreenMailMailbox();
    cleanups.push(() => created.remove());
    return created;
  };

  const bootForBackground = async (world: SessionWorld): Promise<MobileSession> => {
    const session = await world.owner.acquire('background');
    await session.connection.ready;
    return session;
  };

  const becomeActive = async (): Promise<void> => {
    Reflect.set(AppState, 'currentState', 'active');
    await resumeApp();
  };

  it('starts the core before it composes the parts that need its native glue', async () => {
    const world = startSessionWorld(cleanups);

    await (
      await world.owner.acquire('foreground')
    ).connection.ready;

    expect(world.startOrder()).toEqual(['core', 'random', 'opening']);
  });

  it('boots one core for a background acquire without a mounted root', async () => {
    const world = startSessionWorld(cleanups);

    const session = await bootForBackground(world);

    expect(await world.owner.acquire('background')).toBe(session);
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

  it('starts no send power before the app is active', async () => {
    const world = startSessionWorld(cleanups);

    await bootForBackground(world);

    await expectNeverHappens(() => world.powerPosts().length > 0 || world.time.events.length > 0);

    await becomeActive();

    await waitFor(() => {
      expect(world.powerPosts()).toEqual(['resume']);
    });
  });

  it('posts resume at once for a background acquire while the app is active', async () => {
    Reflect.set(AppState, 'currentState', 'active');
    const world = startSessionWorld(cleanups);

    await bootForBackground(world);

    await waitFor(() => {
      expect(world.powerPosts()).toEqual(['resume']);
    });
    expect(world.boots()).toBe(1);
  });

  it('boots a root mounted in the background suspended and resumes it on active', async () => {
    const world = startSessionWorld(cleanups);

    await render(<BootGate owner={world.owner}>{() => <Text>Schránka</Text>}</BootGate>);
    await screen.findByText('Schránka');

    await waitFor(() => {
      expect(world.logs).toContainEqual(expect.stringContaining(CORE_WAITS_FOR_RESUME));
    });
    await expectNeverHappens(() => world.powerPosts().length > 0);

    await becomeActive();

    await waitFor(() => {
      expect(world.powerPosts()).toEqual(['resume']);
    });
    expect(world.boots()).toBe(1);
  });
});
