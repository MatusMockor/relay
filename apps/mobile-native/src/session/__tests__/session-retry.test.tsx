import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { expectNeverHappens } from '../../../test/support/never-happens';
import { type Cleanups } from '../../../test/support/send-world';
import { type SessionWorld, startSessionWorld } from '../../../test/support/session-world';
import { runBackgroundRefresh } from '../../background/run-background-refresh';
import { BootGate } from '../BootGate';

jest.setTimeout(30_000);

const BOOT_FAILED = 'Aplikáciu sa nepodarilo spustiť';
const SHUTDOWN_WAIT = { timeout: 8_000 };

describe('retrying the boot with one session owner', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const showBootError = async (world: SessionWorld): Promise<void> => {
    await render(
      <BootGate owner={world.owner} bootTimeoutMs={10}>
        {() => <Text>Schránka</Text>}
      </BootGate>,
    );
    await screen.findByText(BOOT_FAILED);
  };

  const retry = async (): Promise<void> => {
    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));
    await screen.findByText(BOOT_FAILED, {}, SHUTDOWN_WAIT);
  };

  it('boots a fresh core when a still booting core has no holder', async () => {
    const world = startSessionWorld(cleanups, { boot: 'never' });
    await showBootError(world);
    const hung = await world.owner.acquire('foreground');

    await retry();

    expect(world.boots()).toBe(2);
    expect(await world.owner.acquire('foreground')).not.toBe(hung);
  });

  it('keeps a still booting core while a background run holds it', async () => {
    const world = startSessionWorld(cleanups, { boot: 'never' });
    const hold = await world.owner.hold('background');
    await showBootError(world);

    await retry();

    expect(world.boots()).toBe(1);
    expect(await world.owner.acquire('foreground')).toBe(hold.session);

    hold.release();
    await retry();

    expect(world.boots()).toBe(2);
  });

  it('keeps a core that finished booting', async () => {
    const world = startSessionWorld(cleanups);
    const session = await world.owner.acquire('background');
    await session.connection.ready;

    await world.owner.releaseForRetry();

    expect(await world.owner.acquire('foreground')).toBe(session);
    expect(world.boots()).toBe(1);
  });

  it('lets go of the core when a background run ends', async () => {
    const world = startSessionWorld(cleanups, { boot: 'never' });
    const logs: string[] = [];

    const outcome = await runBackgroundRefresh({
      hold: (stopped) => world.owner.hold('background', stopped),
      expired: new AbortController().signal,
      budgetMs: 20,
      log: (line) => logs.push(line),
    });
    await world.owner.releaseForRetry();
    await world.owner.acquire('foreground');

    expect(outcome).toBe('failed');
    expect(logs).toEqual(['relay-background-refresh finished: failed (timeout)']);
    expect(world.boots()).toBe(2);
  });

  it('waits for the old core to shut down before a hold boots a new one', async () => {
    const world = startSessionWorld(cleanups, { boot: 'never' });
    await world.owner.acquire('foreground');

    const retried = world.owner.releaseForRetry();
    const hold = await world.owner.hold('background');
    await retried;
    hold.release();

    expect(world.startOrder().filter((step) => step !== 'random' && step !== 'opening')).toEqual([
      'core',
      'closed',
      'core',
    ]);
  });

  it('boots a fresh core for the next refresh after a failed background boot', async () => {
    const world = startSessionWorld(cleanups, { boot: 'fail-first' });
    const logs: string[] = [];
    const refresh = () =>
      runBackgroundRefresh({
        hold: (stopped) => world.owner.hold('background', stopped),
        expired: new AbortController().signal,
        budgetMs: 10_000,
        log: (line) => logs.push(line),
      });

    expect(await refresh()).toBe('failed');
    expect(await refresh()).toBe('success');

    expect(logs).toEqual([
      'relay-background-refresh finished: failed (not_ready)',
      'relay-background-refresh finished: success',
    ]);
    expect(world.boots()).toBe(2);
  });

  it('keeps a failed core while a background run still holds it', async () => {
    const world = startSessionWorld(cleanups, { boot: 'fail-first' });
    const hold = await world.owner.hold('background');
    await expect(hold.session.connection.ready).rejects.toBeDefined();

    expect(await world.owner.acquire('background')).toBe(hold.session);

    hold.release();
    expect(await world.owner.acquire('background')).not.toBe(hold.session);
    expect(world.boots()).toBe(2);
  });

  it('keeps a booting core that a hold selected in the same turn as a retry', async () => {
    const world = startSessionWorld(cleanups, { boot: 'never' });
    const session = await world.owner.acquire('foreground');

    const held = world.owner.hold('background');
    const retried = world.owner.releaseForRetry();
    const hold = await held;
    await retried;

    expect(hold.session).toBe(session);
    expect(await world.owner.acquire('foreground')).toBe(session);
    expect(world.boots()).toBe(1);
    hold.release();
  });

  it('counts a hold that waits for the first boot before a retry in the same turn', async () => {
    const world = startSessionWorld(cleanups, { boot: 'never' });

    const held = world.owner.hold('background');
    const retried = world.owner.releaseForRetry();
    const hold = await held;
    await retried;
    await world.owner.releaseForRetry();

    expect(await world.owner.acquire('foreground')).toBe(hold.session);
    expect(world.boots()).toBe(1);
    hold.release();
  });

  it('boots no core for a refresh that gave up while the old core shut down', async () => {
    const world = startSessionWorld(cleanups, { boot: 'never' });
    await world.owner.acquire('foreground');
    const logs: string[] = [];
    const retried = world.owner.releaseForRetry();

    const outcome = await runBackgroundRefresh({
      hold: (stopped) => world.owner.hold('background', stopped),
      expired: new AbortController().signal,
      budgetMs: 20,
      log: (line) => logs.push(line),
    });
    await retried;

    expect(outcome).toBe('failed');
    expect(logs).toEqual(['relay-background-refresh finished: failed (timeout)']);
    await expectNeverHappens(() => world.boots() > 1);
  });
});
