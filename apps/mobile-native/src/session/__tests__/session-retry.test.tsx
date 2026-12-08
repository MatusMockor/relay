import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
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
    const hung = world.owner.acquire('foreground');

    await retry();

    expect(world.boots()).toBe(2);
    expect(world.owner.acquire('foreground')).not.toBe(hung);
  });

  it('keeps a still booting core while a background run holds it', async () => {
    const world = startSessionWorld(cleanups, { boot: 'never' });
    const hold = world.owner.hold('background');
    await showBootError(world);

    await retry();

    expect(world.boots()).toBe(1);
    expect(world.owner.acquire('foreground')).toBe(hold.session);

    hold.release();
    await retry();

    expect(world.boots()).toBe(2);
  });

  it('keeps a core that finished booting', async () => {
    const world = startSessionWorld(cleanups);
    const session = world.owner.acquire('background');
    await session.connection.ready;

    await world.owner.releaseForRetry();

    expect(world.owner.acquire('foreground')).toBe(session);
    expect(world.boots()).toBe(1);
  });

  it('lets go of the core when a background run ends', async () => {
    const world = startSessionWorld(cleanups, { boot: 'never' });
    const logs: string[] = [];

    const outcome = await runBackgroundRefresh({
      hold: () => world.owner.hold('background'),
      expired: new AbortController().signal,
      budgetMs: 20,
      log: (line) => logs.push(line),
    });
    await world.owner.releaseForRetry();
    world.owner.acquire('foreground');

    expect(outcome).toBe('failed');
    expect(logs).toEqual(['relay-background-refresh finished: failed (timeout)']);
    expect(world.boots()).toBe(2);
  });
});
